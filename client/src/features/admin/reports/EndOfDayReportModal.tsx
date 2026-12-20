import { isDirectorRole, type EndOfDayReport, type ExpenseCategory } from '@future/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  Coins,
  FileText,
  Globe,
  Lock,
  Printer,
  RefreshCw,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../components/Auth';
import { DatePicker } from '../../../components/forms/DatePicker';
import { formatPrice, today } from '../../../lib/api';
import { adminApi } from '../../../lib/portal-api';
import { DailyZakatCard } from '../components/DailyZakatCard';
import { ReportDiscountsSection } from './ReportDiscountsSection';
import {
  EXPENSE_CATEGORY_LABEL_MAP,
  FUNDING_SOURCE_LABEL_MAP,
} from '../components/ExpensesDrawerModal';

interface EndOfDayReportModalProps {
  open: boolean;
  onClose: () => void;
  initialDate?: string;
}

export function EndOfDayReportModal({ open, onClose, initialDate }: EndOfDayReportModalProps) {
  const { user } = useAuth();
  const isDirector = isDirectorRole(user?.role);
  const queryClient = useQueryClient();
  const [selectedDate, setSelectedDate] = useState<string>(initialDate || today());
  const [summaryNotes] = useState<string>('');
  const [finalizing, setFinalizing] = useState(false);
  const [settleZakatOnFinalize, setSettleZakatOnFinalize] = useState(true);
  const [actionError, setActionError] = useState('');

  const reportQuery = useQuery<EndOfDayReport>({
    queryKey: ['admin', 'daily-report', selectedDate],
    queryFn: () => adminApi.endOfDayReport(selectedDate),
    enabled: open && Boolean(selectedDate),
  });

  useEffect(() => {
    if (open) {
      document.body.classList.add('eod-report-active');
      return () => {
        document.body.classList.remove('eod-report-active');
      };
    }
  }, [open]);

  if (!open) return null;

  const report = reportQuery.data;
  const m = report?.metrics;
  const isPastDay = Boolean(report && report.date < today());

  async function handleFinalize() {
    if (!report) return;
    if (m && m.unresolvedCount > 0) {
      if (
        !window.confirm(
          `يوجد ${m.unresolvedCount} مواعيد لم يتم حسمها بعد (معلقة أو مؤكدة). هل أنت متأكد من اعتماد التقرير كنهائي الآن؟`,
        )
      ) {
        return;
      }
    }
    setFinalizing(true);
    setActionError('');
    try {
      const shouldSettleZakat =
        settleZakatOnFinalize &&
        Boolean(report.zakat?.enabled && (report.zakat?.remainingAmount ?? 0) > 0);
      await adminApi.finalizeEndOfDayReport({
        date: selectedDate,
        summaryNotes,
        settleZakat: shouldSettleZakat,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'daily-report'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'expenses'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] }),
      ]);
    } catch (err) {
      setActionError((err as Error).message || 'تعذر اعتماد التقرير');
    } finally {
      setFinalizing(false);
    }
  }

  function handlePrint() {
    window.print();
  }

  return createPortal(
    <div className="eod-modal-backdrop" onClick={onClose}>
      <div
        className="eod-modal-container"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: '#f8fafc',
          borderRadius: '16px',
          maxWidth: '1000px',
          width: '95vw',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
          direction: 'rtl',
        }}
      >
        {/* Modal Top Header (Hidden on print) */}
        <div
          className="eod-no-print"
          style={{
            padding: '1.1rem 1.5rem',
            background: '#ffffff',
            borderBottom: '1.5px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '10px',
                background: '#ecfdf5',
                color: '#059669',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <FileText size={24} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 900, color: '#0f172a', margin: 0 }}>
                تقرير نهاية اليوم (End-of-Day Report)
              </h2>
              <p style={{ fontSize: '0.82rem', color: '#64748b', margin: '0.15rem 0 0 0' }}>
                المراجعة والتقفيل اليومي المتكامل: تشغيلي، طبي، ومالي معتمد
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <div style={{ minWidth: '140px', flex: '1 1 140px' }}>
              <DatePicker value={selectedDate} onChange={setSelectedDate} />
            </div>

            <button
              type="button"
              onClick={handlePrint}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.6rem 1rem',
                borderRadius: '8px',
                background: '#0f172a',
                color: '#ffffff',
                border: 'none',
                fontWeight: 750,
                fontSize: '0.85rem',
                cursor: 'pointer',
              }}
              title="طباعة التقرير أو حفظه كـ PDF"
            >
              <Printer size={16} /> طباعة / حفظ PDF
            </button>

            <button
              type="button"
              onClick={onClose}
              style={{
                background: '#f1f5f9',
                border: 'none',
                borderRadius: '8px',
                width: '36px',
                height: '36px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#475569',
                cursor: 'pointer',
              }}
              aria-label="إغلاق"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Modal Scrollable Content */}
        <div
          className="eod-modal-scroll-area"
          style={{ padding: '1.5rem', overflowY: 'auto', flex: 1 }}
        >
          {reportQuery.isLoading && (
            <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
              <RefreshCw size={32} className="spin" style={{ margin: '0 auto 1rem auto' }} />
              <div>جارٍ حساب وتوليد التقرير المعتمد...</div>
            </div>
          )}

          {reportQuery.isError && (
            <div
              style={{
                padding: '1.5rem',
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                borderRadius: '12px',
              }}
            >
              تعذر تحميل التقرير لليوم المحدد.
            </div>
          )}

          {report && m && (
            <div
              className="eod-report-document"
              style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}
            >
              {/* Document Header & Status Banner */}
              <div
                className="eod-header-banner"
                style={{
                  background: '#ffffff',
                  border: '1.5px solid #e2e8f0',
                  borderRadius: '14px',
                  padding: '1.25rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '1rem',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.85rem', color: '#64748b', fontWeight: 700 }}>
                    مركز المستقبل للتغذية العلاجية والتخسيس · د. رنا ياسر الشوري
                  </div>
                  <div
                    style={{
                      fontSize: '1.2rem',
                      fontWeight: 900,
                      color: '#0f172a',
                      marginTop: '0.2rem',
                    }}
                  >
                    تقرير يوم: {report.date}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  {report.status === 'final' ? (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        padding: '0.45rem 0.9rem',
                        borderRadius: '20px',
                        background: '#ecfdf5',
                        border: '1.5px solid #a7f3d0',
                        color: '#065f46',
                        fontWeight: 850,
                        fontSize: '0.88rem',
                      }}
                    >
                      <CheckCircle2 size={16} /> تقرير نهائي معتمد ومقفل
                    </span>
                  ) : (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        padding: '0.45rem 0.9rem',
                        borderRadius: '20px',
                        background: '#fffbeb',
                        border: '1.5px solid #fde68a',
                        color: '#92400e',
                        fontWeight: 850,
                        fontSize: '0.88rem',
                      }}
                    >
                      <Clock size={16} />{' '}
                      {isPastDay
                        ? m.unresolvedCount > 0
                          ? 'يوم منتهٍ · بانتظار الحسم والاعتماد'
                          : 'يوم منتهٍ · بانتظار الاعتماد'
                        : 'تقرير مبدئي (جارٍ أثناء اليوم)'}
                    </span>
                  )}

                  {report.status === 'draft' &&
                    (isDirector ? (
                      <div
                        className="eod-no-print"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.65rem',
                          flexWrap: 'wrap',
                        }}
                      >
                        {report.zakat?.enabled && (report.zakat?.remainingAmount ?? 0) > 0 && (
                          <label
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.4rem',
                              fontSize: '0.8rem',
                              fontWeight: 700,
                              color: '#0f766e',
                              background: '#f0fdfa',
                              border: '1px solid #99f6e4',
                              borderRadius: '8px',
                              padding: '0.42rem 0.7rem',
                              cursor: 'pointer',
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={settleZakatOnFinalize}
                              onChange={(e) => setSettleZakatOnFinalize(e.target.checked)}
                            />
                            <span>
                              خصم الزكاة مع الاعتماد ({formatPrice(report.zakat.remainingAmount)} ج.م)
                            </span>
                          </label>
                        )}
                        <button
                          type="button"
                          onClick={handleFinalize}
                          disabled={finalizing}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.4rem',
                            padding: '0.5rem 1rem',
                            borderRadius: '8px',
                            background: '#059669',
                            color: '#ffffff',
                            border: 'none',
                            fontWeight: 800,
                            fontSize: '0.85rem',
                            cursor: 'pointer',
                          }}
                        >
                          <Lock size={15} />{' '}
                          {finalizing ? 'جارٍ الاعتماد...' : 'اعتماد التقرير كنهائي'}
                        </button>
                      </div>
                    ) : (
                      <span
                        className="eod-no-print"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          padding: '0.45rem 0.85rem',
                          borderRadius: '8px',
                          background: '#f1f5f9',
                          border: '1px solid #cbd5e1',
                          color: '#475569',
                          fontWeight: 750,
                          fontSize: '0.82rem',
                        }}
                      >
                        <Lock size={14} /> الاعتماد النهائي مخصص للدكتورة رنا فقط
                      </span>
                    ))}
                </div>
              </div>

              {actionError && (
                <div
                  style={{
                    padding: '0.75rem 1rem',
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    color: '#b91c1c',
                    borderRadius: '10px',
                    fontSize: '0.88rem',
                  }}
                >
                  {actionError}
                </div>
              )}

              {/* Unresolved Alert Banner (if any) */}
              {m.unresolvedCount > 0 && (
                <div
                  className="eod-alert-banner"
                  style={{
                    background: '#fef3c7',
                    border: '1.5px solid #fcd34d',
                    borderRadius: '12px',
                    padding: '1rem',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.75rem',
                    color: '#92400e',
                  }}
                >
                  <AlertCircle size={20} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
                  <div>
                    <div style={{ fontWeight: 850, fontSize: '0.95rem' }}>
                      تنبيه حالات معلقة لم يتم حسمها ({m.unresolvedCount} حالة):
                    </div>
                    <div style={{ fontSize: '0.82rem', marginTop: '0.2rem', lineHeight: 1.5 }}>
                      يوجد مواعيد مؤكدة أو قيد الانتظار لم تُسجل كحضور أو اعتذار أو كشف مكتمل. يرجى
                      مراجعتها لحسم الحسابات.
                    </div>
                  </div>
                </div>
              )}

              {/* 4 Primary Metric Cards */}
              <div
                className="eod-metrics-grid"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '1rem',
                }}
              >
                {/* Card 1: Bookings & Attendance */}
                <div
                  className="eod-metric-card"
                  style={{
                    background: '#ffffff',
                    border: '1.5px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '1.1rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '0.75rem',
                    }}
                  >
                    <span style={{ fontWeight: 850, fontSize: '0.9rem', color: '#334155' }}>
                      1. حركة ومسار المواعيد
                    </span>
                    <Calendar size={18} color="#2563eb" />
                  </div>
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.5rem',
                        fontSize: '0.9rem',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: '#1e293b', fontWeight: 700 }}>إجمالي الحجوزات:</span>
                        <strong style={{ color: '#0f172a', fontWeight: 800 }}>{m.totalBookings}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: '#059669', fontWeight: 800 }}>الكشوفات المكتملة:</span>
                        <strong style={{ color: '#059669', fontWeight: 800 }}>{m.completedTotal}</strong>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          paddingRight: '0.8rem',
                          color: '#334155',
                          fontSize: '0.86rem',
                          fontWeight: 600,
                        }}
                      >
                        <span>• زيارات العيادة:</span>
                        <strong style={{ color: '#0f172a', fontWeight: 800 }}>{m.clinicVisitsCompleted}</strong>
                      </div>
                      {m.onlineConsultationsCompleted > 0 && (
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            paddingRight: '0.8rem',
                            color: '#334155',
                            fontSize: '0.86rem',
                            fontWeight: 600,
                          }}
                        >
                          <span>• سجلات سابقة (أونلاين):</span>
                          <strong style={{ color: '#0f172a', fontWeight: 800 }}>{m.onlineConsultationsCompleted}</strong>
                        </div>
                      )}
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          borderTop: '1px solid #f1f5f9',
                          paddingTop: '0.4rem',
                        }}
                      >
                        <span style={{ color: '#b91c1c', fontWeight: 700 }}>عدم حضور (No-show):</span>
                        <strong style={{ color: '#b91c1c', fontWeight: 800 }}>{m.noShowCount}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: '#334155', fontWeight: 700 }}>إلغاءات ورفض:</span>
                        <strong style={{ color: '#0f172a', fontWeight: 800 }}>{m.cancelledCount}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: '#d97706', fontWeight: 700 }}>حالات لم تُحسم:</span>
                        <strong style={{ color: '#d97706', fontWeight: 800 }}>{m.unresolvedCount}</strong>
                      </div>
                    </div>
                </div>

                {/* Card 2: Revenue & Collections */}
                <div
                  className="eod-metric-card"
                  style={{
                    background: '#ffffff',
                    border: '1.5px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '1.1rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '0.75rem',
                    }}
                  >
                    <span style={{ fontWeight: 850, fontSize: '0.9rem', color: '#334155' }}>
                      2. الإيرادات والدرج والخزنة
                    </span>
                    <Coins size={18} color="#059669" />
                  </div>
                  {(() => {
                    const drawerExp = m.dailyDrawerExpenses ?? 0;
                    const budgetExp = m.monthlyBudgetExpenses ?? 0;
                    const netDrawer =
                      m.netDailyDrawerRevenue ??
                      Math.max(
                        0,
                        m.clinicAppointmentsRevenue +
                          m.subscriptionsCollectedRevenue +
                          (m.inbodyCollectedRevenue || 0) -
                          drawerExp,
                      );
                    const totalAfterDrawer = Math.max(0, m.actualCollectedRevenue - drawerExp);
                    return (
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.45rem',
                          fontSize: '0.85rem',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            background: '#f8fafc',
                            padding: '0.4rem 0.6rem',
                            borderRadius: '8px',
                            border: '1px solid #e2e8f0',
                          }}
                        >
                          <span style={{ color: '#334155', fontWeight: 800 }}>
                            إجمالي التحصيل اليوم:
                          </span>
                          <strong style={{ color: '#0f172a', fontSize: '0.96rem' }}>
                            {formatPrice(m.actualCollectedRevenue)}
                          </strong>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: '0.88rem',
                            color: '#1e293b',
                            fontWeight: 700,
                          }}
                        >
                          <span>كشوفات العيادة المحصلة:</span>
                          <strong style={{ color: '#0f172a', fontWeight: 800 }}>{formatPrice(m.clinicAppointmentsRevenue)}</strong>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: '0.88rem',
                            color: '#1e293b',
                            fontWeight: 700,
                          }}
                        >
                          <span>اشتراكات البرامج:</span>
                          <strong style={{ color: '#0f172a', fontWeight: 800 }}>{formatPrice(m.subscriptionsCollectedRevenue)}</strong>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: '0.88rem',
                            color: '#1e293b',
                            fontWeight: 700,
                          }}
                        >
                          <span>جلسات وأجهزة التفتيت:</span>
                          <strong style={{ color: '#0f172a', fontWeight: 800 }}>{formatPrice(m.deviceSessionsCollectedRevenue)}</strong>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: '0.88rem',
                            color: (m.inbodyCollectedRevenue || 0) > 0 ? '#0f766e' : '#1e293b',
                            fontWeight: 700,
                          }}
                        >
                          <span>تحصيل InBody ({m.inbodyPaidCount || 0}):</span>
                          <strong style={{ fontWeight: 800 }}>{formatPrice(m.inbodyCollectedRevenue || 0)}</strong>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            borderTop: '1px solid #f1f5f9',
                            paddingTop: '0.4rem',
                          }}
                        >
                          <span
                            style={{
                              color: drawerExp > 0 ? '#be123c' : '#64748b',
                              fontWeight: drawerExp > 0 ? 800 : 500,
                            }}
                          >
                            خصومات من درج اليوم:
                          </span>
                          <strong style={{ color: drawerExp > 0 ? '#be123c' : '#64748b' }}>
                            {drawerExp > 0 ? `- ${formatPrice(drawerExp)}` : formatPrice(0)}
                          </strong>
                        </div>
                        {isDirector && budgetExp > 0 && (
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              fontSize: '0.78rem',
                              color: '#1d4ed8',
                            }}
                          >
                            <span>من الميزانية الشهرية (لا تُخصم من الدرج):</span>
                            <strong>{formatPrice(budgetExp)}</strong>
                          </div>
                        )}
                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.15rem',
                            background: '#ecfdf5',
                            padding: '0.45rem 0.6rem',
                            borderRadius: '8px',
                            border: '1px solid #a7f3d0',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                            }}
                          >
                            <span style={{ color: '#065f46', fontWeight: 850 }}>
                              صافي درج العيادة:
                            </span>
                            <strong style={{ color: '#065f46', fontSize: '1.02rem' }}>
                              {formatPrice(netDrawer)}
                            </strong>
                          </div>
                          {m.deviceSessionsCollectedRevenue > 0 && (
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                fontSize: '0.75rem',
                                color: '#047857',
                              }}
                            >
                              <span>الصافي شامل الأجهزة:</span>
                              <strong>{formatPrice(totalAfterDrawer)}</strong>
                            </div>
                          )}
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            borderTop: '1px solid #f1f5f9',
                            paddingTop: '0.4rem',
                          }}
                        >
                          <span style={{ color: '#b45309' }}>مستحقات غير محصلة:</span>
                          <strong style={{ color: '#b45309' }}>
                            {formatPrice(m.outstandingUncollectedAmount)}
                          </strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: '#64748b' }}>مبالغ مستردة (Refunds):</span>
                          <strong>{formatPrice(m.refundedAmount)}</strong>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: '6px',
                            borderTop: '1px solid #f1f5f9',
                            paddingTop: '0.4rem',
                          }}
                        >
                          <span
                            style={{
                              color: (m.totalDiscountsAmount ?? 0) > 0 ? '#047857' : '#64748b',
                              fontWeight: (m.totalDiscountsAmount ?? 0) > 0 ? 800 : 500,
                            }}
                          >
                            خصومات ومجانيات الحالات:
                          </span>
                          <strong
                            style={{
                              color: (m.totalDiscountsAmount ?? 0) > 0 ? '#047857' : '#64748b',
                              textAlign: 'left',
                            }}
                          >
                            {(m.totalDiscountsAmount ?? 0) > 0
                              ? `${formatPrice(m.totalDiscountsAmount ?? 0)} (${m.freeVisitsCount ?? 0} مجاناً · ${m.discountedVisitsCount ?? 0} خصم)`
                              : formatPrice(0)}
                          </strong>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Card 3: Shift & Operational Time */}
                <div
                  className="eod-metric-card"
                  style={{
                    background: '#ffffff',
                    border: '1.5px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '1.1rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '0.75rem',
                    }}
                  >
                    <span style={{ fontWeight: 850, fontSize: '0.9rem', color: '#334155' }}>
                      3. كفاءة الوقت والتشغيل
                    </span>
                    <Clock size={18} color="#d97706" />
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.45rem',
                      fontSize: '0.85rem',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b' }}>بداية وردية الدكتورة:</span>
                      <strong>
                        {m.doctorShiftStartedAt
                          ? new Date(m.doctorShiftStartedAt).toLocaleTimeString('ar-EG', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : 'لم تبدأ'}
                      </strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b' }}>نهاية الوردية:</span>
                      <strong>
                        {m.doctorShiftEndedAt
                          ? new Date(m.doctorShiftEndedAt).toLocaleTimeString('ar-EG', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : !m.doctorShiftStartedAt
                            ? 'لم تبدأ'
                            : isPastDay
                              ? 'انتهى اليوم'
                              : 'جارية حالياً'}
                      </strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b' }}>إجمالي فترات التوقف:</span>
                      <strong
                        style={{ color: m.doctorShiftPausedMinutes > 0 ? '#d97706' : '#059669' }}
                      >
                        {m.doctorShiftPausedMinutes} دقيقة
                      </strong>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        borderTop: '1px solid #f1f5f9',
                        paddingTop: '0.4rem',
                      }}
                    >
                      <span style={{ color: '#0f172a', fontWeight: 700 }}>متوسط وقت الانتظار:</span>
                      <strong style={{ color: '#2563eb' }}>{m.averageWaitMinutes} دقيقة</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#0f172a', fontWeight: 700 }}>
                        متوسط مدة الكشف الفعلية:
                      </span>
                      <strong style={{ color: '#059669' }}>
                        {m.averageConsultationDurationMinutes} دقيقة
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Card 4: Patients Activity */}
                <div
                  className="eod-metric-card"
                  style={{
                    background: '#ffffff',
                    border: '1.5px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '1.1rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '0.75rem',
                    }}
                  >
                    <span style={{ fontWeight: 850, fontSize: '0.9rem', color: '#334155' }}>
                      4. نشاط وتصنيف المرضى
                    </span>
                    <Globe size={18} color="#059669" />
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.45rem',
                      fontSize: '0.85rem',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#0f172a' }}>مرضى جدد لأول مرة:</span>
                      <strong style={{ color: '#059669' }}>{m.newPatientsCount}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#0f172a' }}>مرضى عائدون للمتابعة:</span>
                      <strong style={{ color: '#2563eb' }}>{m.returningPatientsCount}</strong>
                    </div>
                    {m.onlineCompletedCount > 0 && (
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          borderTop: '1px solid #f1f5f9',
                          paddingTop: '0.4rem',
                        }}
                      >
                        <span style={{ color: '#64748b' }}>سجلات سابقة عن بُعد:</span>
                        <strong>{m.onlineCompletedCount}</strong>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Daily Zakat Auto-Calculated Card */}
              {report.zakat && (
                <div className="eod-no-print">
                  <DailyZakatCard
                    date={selectedDate}
                    initialStatus={report.zakat}
                    compact
                    onSettled={() => {
                      void reportQuery.refetch();
                    }}
                  />
                </div>
              )}

              {/* Standalone InBody Collections Section */}
              {report.inbodyCollectionsList && report.inbodyCollectionsList.length > 0 && (
                <div
                  className="eod-table-container"
                  style={{
                    background: '#ffffff',
                    border: '1.5px solid #99f6e4',
                    borderRadius: '12px',
                    padding: '1.1rem',
                    overflowX: 'auto',
                    marginBottom: '1rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '0.75rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Coins size={18} color="#0f766e" />
                      <h3
                        style={{
                          fontSize: '0.98rem',
                          fontWeight: 900,
                          color: '#0f172a',
                          margin: 0,
                        }}
                      >
                        تحصيلات InBody المنفصلة ({report.inbodyCollectionsList.length})
                      </h3>
                    </div>
                    <strong style={{ color: '#0f766e', fontSize: '0.95rem' }}>
                      {formatPrice(
                        report.inbodyCollectionsList.reduce((s, item) => s + item.amount, 0),
                      )}
                    </strong>
                  </div>
                  <table
                    style={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      fontSize: '0.85rem',
                      textAlign: 'right',
                    }}
                  >
                    <thead>
                      <tr style={{ borderBottom: '1.5px solid #e2e8f0', color: '#64748b' }}>
                        <th style={{ padding: '0.45rem 0.5rem' }}>#</th>
                        <th style={{ padding: '0.45rem 0.5rem' }}>الاسم (اختياري)</th>
                        <th style={{ padding: '0.45rem 0.5rem' }}>ملاحظات</th>
                        <th style={{ padding: '0.45rem 0.5rem' }}>بواسطة</th>
                        <th style={{ padding: '0.45rem 0.5rem' }}>المبلغ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.inbodyCollectionsList.map((item, idx) => (
                        <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '0.45rem 0.5rem', color: '#64748b' }}>{idx + 1}</td>
                          <td style={{ padding: '0.45rem 0.5rem', fontWeight: 700 }}>
                            {item.patientName || 'حالة InBody'}
                          </td>
                          <td style={{ padding: '0.45rem 0.5rem', color: '#64748b' }}>
                            {item.notes || '—'}
                          </td>
                          <td style={{ padding: '0.45rem 0.5rem', color: '#64748b' }}>
                            {item.recordedByName || '—'}
                          </td>
                          <td style={{ padding: '0.45rem 0.5rem', fontWeight: 800, color: '#0f766e' }}>
                            {formatPrice(item.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Linked Daily Expenses & Vault Deductions Section */}
              <div
                className="eod-table-container"
                style={{
                  background: '#ffffff',
                  border: '1.5px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '1.1rem',
                  overflowX: 'auto',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                    marginBottom: '0.75rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Wallet size={18} color="#be123c" />
                    <h3
                      style={{ fontSize: '0.98rem', fontWeight: 900, color: '#0f172a', margin: 0 }}
                    >
                      خصومات ومصروفات اليوم المرتبطة بالخزنة ({report.expensesList?.length || 0})
                    </h3>
                  </div>
                  <Link
                    to="/admin/expenses"
                    onClick={onClose}
                    className="eod-no-print"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.35rem 0.75rem',
                      borderRadius: '8px',
                      background: '#f0fdf4',
                      border: '1px solid #bbf7d0',
                      color: '#065f46',
                      fontSize: '0.78rem',
                      fontWeight: 800,
                      textDecoration: 'none',
                    }}
                  >
                    <span>فتح سجل المصروفات والخزنة</span>
                    <ArrowUpRight size={14} />
                  </Link>
                </div>

                {!report.expensesList || report.expensesList.length === 0 ? (
                  <div
                    style={{
                      padding: '0.75rem 0.9rem',
                      background: '#f8fafc',
                      borderRadius: '8px',
                      color: '#64748b',
                      fontSize: '0.84rem',
                      fontWeight: 600,
                    }}
                  >
                    لا توجد أي مصروفات أو خصومات مسجلة في هذا اليوم.
                  </div>
                ) : (
                  <table
                    style={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      fontSize: '0.84rem',
                      textAlign: 'right',
                    }}
                  >
                    <thead>
                      <tr style={{ borderBottom: '2px solid #e2e8f0', color: '#64748b' }}>
                        <th style={{ padding: '0.55rem 0.5rem' }}>البيان / السبب</th>
                        <th style={{ padding: '0.55rem 0.5rem', whiteSpace: 'nowrap' }}>التصنيف</th>
                        <th style={{ padding: '0.55rem 0.5rem', whiteSpace: 'nowrap' }}>
                          مصدر الخصم
                        </th>
                        <th style={{ padding: '0.55rem 0.5rem', whiteSpace: 'nowrap' }}>المسجّل</th>
                        <th
                          style={{
                            padding: '0.55rem 0.5rem',
                            textAlign: 'left',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          المبلغ
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {(isDirector
                        ? report.expensesList
                        : report.expensesList.filter((e) => e.fundingSource !== 'monthly_budget')
                      ).map((exp) => {
                        const isBudget = exp.fundingSource === 'monthly_budget';
                        return (
                          <tr key={exp.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td
                              style={{
                                padding: '0.55rem 0.5rem',
                                fontWeight: 700,
                                color: '#0f172a',
                              }}
                            >
                              {exp.title}
                            </td>
                            <td
                              style={{
                                padding: '0.55rem 0.5rem',
                                color: '#475569',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {EXPENSE_CATEGORY_LABEL_MAP[exp.category as ExpenseCategory] ||
                                'نثريات أخرى'}
                            </td>
                            <td style={{ padding: '0.55rem 0.5rem', whiteSpace: 'nowrap' }}>
                              <span
                                style={{
                                  display: 'inline-block',
                                  padding: '0.15rem 0.55rem',
                                  borderRadius: '999px',
                                  fontSize: '0.74rem',
                                  fontWeight: 800,
                                  background: isBudget ? '#eff6ff' : '#fff1f2',
                                  color: isBudget ? '#1d4ed8' : '#be123c',
                                  border: `1px solid ${isBudget ? '#bfdbfe' : '#fecdd3'}`,
                                }}
                              >
                                {FUNDING_SOURCE_LABEL_MAP[exp.fundingSource]}
                              </span>
                            </td>
                            <td
                              style={{
                                padding: '0.55rem 0.5rem',
                                color: '#475569',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {exp.createdByName || 'إدارة العيادة'}
                            </td>
                            <td
                              style={{
                                padding: '0.55rem 0.5rem',
                                textAlign: 'left',
                                fontWeight: 850,
                                color: isBudget ? '#1d4ed8' : '#be123c',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              - {formatPrice(exp.amount)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Patient Discounts & Free Visits Section */}
              <ReportDiscountsSection
                title="حالات الخصم والمجان اليوم"
                emptyText="لا توجد حالات خصم أو كشوفات مجانية مسجلة في هذا اليوم."
                discounts={report.discountsList || []}
                freeCount={m.freeVisitsCount ?? 0}
                discountedCount={m.discountedVisitsCount ?? 0}
                totalDiscountsAmount={m.totalDiscountsAmount ?? 0}
              />

              {/* Detailed Appointments Table */}
              <div
                className="eod-table-container"
                style={{
                  background: '#ffffff',
                  border: '1.5px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '1.1rem',
                  overflowX: 'auto',
                }}
              >
                <h3
                  style={{
                    fontSize: '1rem',
                    fontWeight: 900,
                    color: '#0f172a',
                    margin: '0 0 0.85rem 0',
                  }}
                >
                  بيان كشوفات ومواعيد اليوم التفصيلية ({report.appointmentsList.length})
                </h3>
                <table
                  style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    fontSize: '0.85rem',
                    textAlign: 'right',
                  }}
                >
                  <thead>
                    <tr style={{ borderBottom: '2px solid #e2e8f0', color: '#64748b' }}>
                      <th style={{ padding: '0.6rem 0.5rem', whiteSpace: 'nowrap' }}>#</th>
                      <th style={{ padding: '0.6rem 0.5rem', minWidth: '155px' }}>المريض</th>
                      <th style={{ padding: '0.6rem 0.5rem', whiteSpace: 'nowrap' }}>النوع</th>
                      <th style={{ padding: '0.6rem 0.5rem' }}>الخدمة</th>
                      <th style={{ padding: '0.6rem 0.5rem', whiteSpace: 'nowrap' }}>
                        الموعد المجدول
                      </th>
                      <th style={{ padding: '0.6rem 0.5rem', whiteSpace: 'nowrap' }}>
                        المدة الفعلية
                      </th>
                      <th style={{ padding: '0.6rem 0.5rem', whiteSpace: 'nowrap' }}>الحالة</th>
                      <th
                        style={{
                          padding: '0.6rem 0.5rem',
                          textAlign: 'left',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        المبلغ
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.appointmentsList.map((a, idx) => (
                      <tr
                        key={a.reference}
                        style={{ borderBottom: '1px solid #f1f5f9', verticalAlign: 'middle' }}
                      >
                        <td
                          style={{
                            padding: '0.65rem 0.5rem',
                            fontWeight: 800,
                            color: '#64748b',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {idx + 1}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', minWidth: '155px' }}>
                          <div
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'flex-start',
                              gap: '0.25rem',
                            }}
                          >
                            <span style={{ fontWeight: 700, color: '#0f172a', lineHeight: 1.45 }}>
                              {a.patientName}
                            </span>
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.35rem',
                                flexWrap: 'wrap',
                              }}
                            >
                              {typeof a.fileNumber === 'number' && a.fileNumber > 0 && (
                                <span
                                  style={{
                                    fontSize: '0.7rem',
                                    fontWeight: 800,
                                    background: '#f1f5f9',
                                    color: '#334155',
                                    border: '1px solid #cbd5e1',
                                    padding: '0.08rem 0.45rem',
                                    borderRadius: '999px',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  ملف <bdi dir="ltr">#{a.fileNumber}</bdi>
                                </span>
                              )}
                              {a.isNewPatient && (
                                <span
                                  style={{
                                    fontSize: '0.7rem',
                                    fontWeight: 700,
                                    background: '#ecfdf5',
                                    color: '#059669',
                                    border: '1px solid #a7f3d0',
                                    padding: '0.08rem 0.45rem',
                                    borderRadius: '999px',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  جديد
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', whiteSpace: 'nowrap' }}>
                          {a.channel === 'online' ? (
                            <span style={{ color: '#7c3aed', fontWeight: 750 }}>أونلاين 🌐</span>
                          ) : (
                            <span style={{ color: '#059669', fontWeight: 750 }}>عيادة 🏥</span>
                          )}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', color: '#475569' }}>
                          {a.serviceTitle}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', whiteSpace: 'nowrap' }}>
                          {a.scheduledTime}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', whiteSpace: 'nowrap' }}>
                          {a.durationMinutes ? `${a.durationMinutes} دقيقة` : '—'}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', whiteSpace: 'nowrap' }}>
                          <span
                            style={{
                              padding: '0.2rem 0.5rem',
                              borderRadius: '6px',
                              fontSize: '0.75rem',
                              fontWeight: 750,
                              background:
                                a.status === 'completed'
                                  ? '#ecfdf5'
                                  : a.status === 'confirmed'
                                    ? '#eff6ff'
                                    : a.status === 'no_show'
                                      ? '#fef2f2'
                                      : '#f1f5f9',
                              color:
                                a.status === 'completed'
                                  ? '#065f46'
                                  : a.status === 'confirmed'
                                    ? '#1d4ed8'
                                    : a.status === 'no_show'
                                      ? '#991b1b'
                                      : '#475569',
                            }}
                          >
                            {a.status === 'completed'
                              ? 'مكتمل'
                              : a.status === 'confirmed'
                                ? 'مؤكد'
                                : a.status === 'no_show'
                                  ? 'غياب'
                                  : a.status}
                          </span>
                        </td>
                        <td
                          style={{ padding: '0.6rem 0.5rem', textAlign: 'left', fontWeight: 800 }}
                        >
                          {a.isSubscriptionCovered ? (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px' }}>
                              <span>{formatPrice(a.price)}</span>
                              <span
                                style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 800,
                                  color: '#065f46',
                                  background: '#ecfdf5',
                                  border: '1px solid #a7f3d0',
                                  borderRadius: '999px',
                                  padding: '1px 6px',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {a.subscriptionSessionNumber
                                  ? `ضمن الاشتراك · جلسة ${a.subscriptionSessionNumber}`
                                  : 'ضمن الاشتراك'}
                              </span>
                            </div>
                          ) : (a.discountAmount ?? 0) > 0 && a.price === 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px' }}>
                              <span
                                style={{
                                  fontSize: '0.73rem',
                                  fontWeight: 850,
                                  color: '#15803d',
                                  background: '#ecfdf5',
                                  border: '1px solid #86efac',
                                  borderRadius: '999px',
                                  padding: '2px 7px',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                بالمجان (0 ج.م)
                              </span>
                              <small style={{ color: '#94a3b8', textDecoration: 'line-through', fontSize: '0.7rem' }}>
                                {formatPrice(a.originalPrice ?? 0)}
                              </small>
                            </div>
                          ) : (a.discountAmount ?? 0) > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px' }}>
                              <span>{formatPrice(a.price)}</span>
                              <span
                                style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 800,
                                  color: '#b45309',
                                  background: '#fffbeb',
                                  border: '1px solid #fde68a',
                                  borderRadius: '999px',
                                  padding: '1px 6px',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                خصم {formatPrice(a.discountAmount ?? 0)} (بدل {formatPrice(a.originalPrice ?? 0)})
                              </span>
                            </div>
                          ) : a.price === 0 ? (
                            <span
                              style={{
                                fontSize: '0.73rem',
                                fontWeight: 850,
                                color: '#15803d',
                                background: '#ecfdf5',
                                border: '1px solid #86efac',
                                borderRadius: '999px',
                                padding: '2px 7px',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              بالمجان (0 ج.م)
                            </span>
                          ) : (
                            formatPrice(a.price)
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Signatures & Seal Section (Visible in Print & Modal) */}
              <div
                className="eod-signatures-card"
                style={{
                  background: '#ffffff',
                  border: '1.5px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '1.25rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-end',
                  marginTop: '0.5rem',
                }}
              >
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '0.82rem', color: '#64748b', marginBottom: '1.5rem' }}>
                    اعتماد وتوقيع الاستقبال
                  </div>
                  <div style={{ fontWeight: 850, fontSize: '0.9rem', color: '#0f172a' }}>
                    موظفة الاستقبال بالعيادة
                  </div>
                </div>

                {/* <div style={{ textAlign: 'center' }}>
                  <div style={{ border: '2px dashed #cbd5e1', padding: '0.5rem 1.5rem', borderRadius: '10px', color: '#94a3b8', fontSize: '0.75rem' }}>
                    خاتم مركز المستقبل الطبي
                  </div>
                </div> */}

                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '0.82rem', color: '#64748b', marginBottom: '1.5rem' }}>
                    اعتماد وتوقيع الطبيبة
                  </div>
                  <div style={{ fontWeight: 850, fontSize: '0.9rem', color: '#0f172a' }}>
                    د. رنا ياسر الشوري
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

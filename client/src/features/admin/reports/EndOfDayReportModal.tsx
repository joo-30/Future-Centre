import type { EndOfDayReport } from '@future/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Coins,
  FileText,
  Globe,
  Lock,
  Printer,
  RefreshCw,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { DatePicker } from '../../../components/forms/DatePicker';
import { formatPrice, today } from '../../../lib/api';
import { adminApi } from '../../../lib/portal-api';

interface EndOfDayReportModalProps {
  open: boolean;
  onClose: () => void;
  initialDate?: string;
}

export function EndOfDayReportModal({
  open,
  onClose,
  initialDate,
}: EndOfDayReportModalProps) {
  const queryClient = useQueryClient();
  const [selectedDate, setSelectedDate] = useState<string>(initialDate || today());
  const [summaryNotes] = useState<string>('');
  const [finalizing, setFinalizing] = useState(false);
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

  async function handleFinalize() {
    if (!report) return;
    if (m && m.unresolvedCount > 0) {
      if (!window.confirm(`يوجد ${m.unresolvedCount} مواعيد لم يتم حسمها بعد (معلقة أو مؤكدة). هل أنت متأكد من اعتماد التقرير كنهائي الآن؟`)) {
        return;
      }
    }
    setFinalizing(true);
    setActionError('');
    try {
      await adminApi.finalizeEndOfDayReport({
        date: selectedDate,
        summaryNotes,
      });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'daily-report'] });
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

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div style={{ minWidth: '150px' }}>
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
        <div className="eod-modal-scroll-area" style={{ padding: '1.5rem', overflowY: 'auto', flex: 1 }}>
          {reportQuery.isLoading && (
            <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
              <RefreshCw size={32} className="spin" style={{ margin: '0 auto 1rem auto' }} />
              <div>جارٍ حساب وتوليد التقرير المعتمد...</div>
            </div>
          )}

          {reportQuery.isError && (
            <div style={{ padding: '1.5rem', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '12px' }}>
              تعذر تحميل التقرير لليوم المحدد.
            </div>
          )}

          {report && m && (
            <div className="eod-report-document" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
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
                  <div style={{ fontSize: '1.2rem', fontWeight: 900, color: '#0f172a', marginTop: '0.2rem' }}>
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
                      <Clock size={16} /> تقرير مبدئي (جارٍ أثناء اليوم)
                    </span>
                  )}

                  {report.status === 'draft' && (
                    <button
                      type="button"
                      onClick={handleFinalize}
                      disabled={finalizing}
                      className="eod-no-print"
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
                      <Lock size={15} /> {finalizing ? 'جارٍ الاعتماد...' : 'اعتماد التقرير كنهائي'}
                    </button>
                  )}
                </div>
              </div>

              {actionError && (
                <div style={{ padding: '0.75rem 1rem', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '10px', fontSize: '0.88rem' }}>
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
                      يوجد مواعيد مؤكدة أو قيد الانتظار لم تُسجل كحضور أو اعتذار أو كشف مكتمل. يرجى مراجعتها لحسم الحسابات.
                    </div>
                  </div>
                </div>
              )}

              {/* 4 Primary Metric Cards */}
              <div className="eod-metrics-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                {/* Card 1: Bookings & Attendance */}
                <div className="eod-metric-card" style={{ background: '#ffffff', border: '1.5px solid #e2e8f0', borderRadius: '12px', padding: '1.1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <span style={{ fontWeight: 850, fontSize: '0.9rem', color: '#334155' }}>1. حركة ومسار المواعيد</span>
                    <Calendar size={18} color="#2563eb" />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.85rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b' }}>إجمالي الحجوزات:</span>
                      <strong style={{ color: '#0f172a' }}>{m.totalBookings}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#059669', fontWeight: 700 }}>الكشوفات المكتملة:</span>
                      <strong style={{ color: '#059669' }}>{m.completedTotal}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', paddingRight: '0.8rem', color: '#64748b', fontSize: '0.8rem' }}>
                      <span>• زيارات العيادة:</span>
                      <strong>{m.clinicVisitsCompleted}</strong>
                    </div>
                    {m.onlineConsultationsCompleted > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', paddingRight: '0.8rem', color: '#64748b', fontSize: '0.8rem' }}>
                        <span>• سجلات سابقة (أونلاين):</span>
                        <strong>{m.onlineConsultationsCompleted}</strong>
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #f1f5f9', paddingTop: '0.4rem' }}>
                      <span style={{ color: '#b91c1c' }}>عدم حضور (No-show):</span>
                      <strong style={{ color: '#b91c1c' }}>{m.noShowCount}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b' }}>إلغاءات ورفض:</span>
                      <strong>{m.cancelledCount}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#d97706' }}>حالات لم تُحسم:</span>
                      <strong style={{ color: '#d97706' }}>{m.unresolvedCount}</strong>
                    </div>
                  </div>
                </div>

                {/* Card 2: Revenue & Collections */}
                <div className="eod-metric-card" style={{ background: '#ffffff', border: '1.5px solid #e2e8f0', borderRadius: '12px', padding: '1.1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <span style={{ fontWeight: 850, fontSize: '0.9rem', color: '#334155' }}>2. الإيرادات والتحصيل الفعلي</span>
                    <Coins size={18} color="#059669" />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.85rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', background: '#ecfdf5', padding: '0.4rem 0.6rem', borderRadius: '8px' }}>
                      <span style={{ color: '#065f46', fontWeight: 800 }}>إجمالي التحصيل اليوم:</span>
                      <strong style={{ color: '#065f46', fontSize: '1rem' }}>{formatPrice(m.actualCollectedRevenue)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#64748b' }}>
                      <span>كشوفات العيادة المحصلة:</span>
                      <strong>{formatPrice(m.clinicAppointmentsRevenue)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#64748b' }}>
                      <span>جلسات وأجهزة التفتيت:</span>
                      <strong>{formatPrice(m.deviceSessionsCollectedRevenue)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#64748b' }}>
                      <span>اشتراكات البرامج:</span>
                      <strong>{formatPrice(m.subscriptionsCollectedRevenue)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #f1f5f9', paddingTop: '0.4rem' }}>
                      <span style={{ color: '#b45309' }}>مستحقات غير محصلة:</span>
                      <strong style={{ color: '#b45309' }}>{formatPrice(m.outstandingUncollectedAmount)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b' }}>مبالغ مستردة (Refunds):</span>
                      <strong>{formatPrice(m.refundedAmount)}</strong>
                    </div>
                  </div>
                </div>

                {/* Card 3: Shift & Operational Time */}
                <div className="eod-metric-card" style={{ background: '#ffffff', border: '1.5px solid #e2e8f0', borderRadius: '12px', padding: '1.1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <span style={{ fontWeight: 850, fontSize: '0.9rem', color: '#334155' }}>3. كفاءة الوقت والتشغيل</span>
                    <Clock size={18} color="#d97706" />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.85rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b' }}>بداية وردية الدكتورة:</span>
                      <strong>{m.doctorShiftStartedAt ? new Date(m.doctorShiftStartedAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) : 'لم تبدأ'}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b' }}>نهاية الوردية:</span>
                      <strong>{m.doctorShiftEndedAt ? new Date(m.doctorShiftEndedAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) : 'جارية حالياً'}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b' }}>إجمالي فترات التوقف:</span>
                      <strong style={{ color: m.doctorShiftPausedMinutes > 0 ? '#d97706' : '#059669' }}>{m.doctorShiftPausedMinutes} دقيقة</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #f1f5f9', paddingTop: '0.4rem' }}>
                      <span style={{ color: '#0f172a', fontWeight: 700 }}>متوسط وقت الانتظار:</span>
                      <strong style={{ color: '#2563eb' }}>{m.averageWaitMinutes} دقيقة</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#0f172a', fontWeight: 700 }}>متوسط مدة الكشف الفعلية:</span>
                      <strong style={{ color: '#059669' }}>{m.averageConsultationDurationMinutes} دقيقة</strong>
                    </div>
                  </div>
                </div>

                {/* Card 4: Patients Activity */}
                <div className="eod-metric-card" style={{ background: '#ffffff', border: '1.5px solid #e2e8f0', borderRadius: '12px', padding: '1.1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <span style={{ fontWeight: 850, fontSize: '0.9rem', color: '#334155' }}>4. نشاط وتصنيف المرضى</span>
                    <Globe size={18} color="#059669" />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.85rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#0f172a' }}>مرضى جدد لأول مرة:</span>
                      <strong style={{ color: '#059669' }}>{m.newPatientsCount}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#0f172a' }}>مرضى عائدون للمتابعة:</span>
                      <strong style={{ color: '#2563eb' }}>{m.returningPatientsCount}</strong>
                    </div>
                    {m.onlineCompletedCount > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #f1f5f9', paddingTop: '0.4rem' }}>
                        <span style={{ color: '#64748b' }}>سجلات سابقة عن بُعد:</span>
                        <strong>{m.onlineCompletedCount}</strong>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Detailed Appointments Table */}
              <div className="eod-table-container" style={{ background: '#ffffff', border: '1.5px solid #e2e8f0', borderRadius: '12px', padding: '1.1rem', overflowX: 'auto' }}>
                <h3 style={{ fontSize: '1rem', fontWeight: 900, color: '#0f172a', margin: '0 0 0.85rem 0' }}>
                  بيان كشوفات ومواعيد اليوم التفصيلية ({report.appointmentsList.length})
                </h3>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', textAlign: 'right' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid #e2e8f0', color: '#64748b' }}>
                      <th style={{ padding: '0.6rem 0.5rem' }}>الكود</th>
                      <th style={{ padding: '0.6rem 0.5rem' }}>المريض</th>
                      <th style={{ padding: '0.6rem 0.5rem' }}>النوع</th>
                      <th style={{ padding: '0.6rem 0.5rem' }}>الخدمة</th>
                      <th style={{ padding: '0.6rem 0.5rem' }}>الموعد المجدول</th>
                      <th style={{ padding: '0.6rem 0.5rem' }}>المدة الفعلية</th>
                      <th style={{ padding: '0.6rem 0.5rem' }}>الحالة</th>
                      <th style={{ padding: '0.6rem 0.5rem', textAlign: 'left' }}>المبلغ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.appointmentsList.map((a) => (
                      <tr key={a.reference} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '0.6rem 0.5rem', fontWeight: 800 }}>{a.reference}</td>
                        <td style={{ padding: '0.6rem 0.5rem' }}>
                          <span style={{ fontWeight: 700 }}>{a.patientName}</span>
                          {a.isNewPatient && (
                            <span style={{ fontSize: '0.72rem', background: '#ecfdf5', color: '#059669', padding: '0.1rem 0.35rem', borderRadius: '4px', marginRight: '0.3rem' }}>
                              جديد
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '0.6rem 0.5rem' }}>
                          {a.channel === 'online' ? (
                            <span style={{ color: '#7c3aed', fontWeight: 750 }}>أونلاين 🌐</span>
                          ) : (
                            <span style={{ color: '#059669', fontWeight: 750 }}>عيادة 🏥</span>
                          )}
                        </td>
                        <td style={{ padding: '0.6rem 0.5rem', color: '#475569' }}>{a.serviceTitle}</td>
                        <td style={{ padding: '0.6rem 0.5rem' }}>{a.scheduledTime}</td>
                        <td style={{ padding: '0.6rem 0.5rem' }}>
                          {a.durationMinutes ? `${a.durationMinutes} دقيقة` : '—'}
                        </td>
                        <td style={{ padding: '0.6rem 0.5rem' }}>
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
                            {a.status === 'completed' ? 'مكتمل' : a.status === 'confirmed' ? 'مؤكد' : a.status === 'no_show' ? 'غياب' : a.status}
                          </span>
                        </td>
                        <td style={{ padding: '0.6rem 0.5rem', textAlign: 'left', fontWeight: 800 }}>
                          {formatPrice(a.price)}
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
                  <div style={{ fontSize: '0.82rem', color: '#64748b', marginBottom: '1.5rem' }}>اعتماد وتوقيع الاستقبال</div>
                  <div style={{ fontWeight: 850, fontSize: '0.9rem', color: '#0f172a' }}>موظفة الاستقبال بالعيادة</div>
                </div>

                <div style={{ textAlign: 'center' }}>
                  <div style={{ border: '2px dashed #cbd5e1', padding: '0.5rem 1.5rem', borderRadius: '10px', color: '#94a3b8', fontSize: '0.75rem' }}>
                    خاتم مركز المستقبل الطبي
                  </div>
                </div>

                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '0.82rem', color: '#64748b', marginBottom: '1.5rem' }}>اعتماد وتوقيع الطبيبة</div>
                  <div style={{ fontWeight: 850, fontSize: '0.9rem', color: '#0f172a' }}>د. رنا ياسر الشوري</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

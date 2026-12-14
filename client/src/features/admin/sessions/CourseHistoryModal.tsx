import type { DeviceCourse } from '@future/shared';
import {
  Banknote,
  Calendar,
  CalendarCheck,
  CreditCard,
  Printer,
  ReceiptText,
  RotateCw,
  Smartphone,
  Trash2,
  UserCheck,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { WhatsAppIcon } from '../../../components/icons/WhatsAppIcon';
import { Modal } from '../../../components/ui';
import { formatPrice, whatsappUrl } from '../../../lib/api';
import { adminApi } from '../../../lib/portal-api';

interface CourseHistoryModalProps {
  open: boolean;
  onClose: () => void;
  course: DeviceCourse | null;
  onRenewCourse?: (course: DeviceCourse) => void;
  onChanged?: () => void;
}

export function CourseHistoryModal({
  open,
  onClose,
  course,
  onRenewCourse,
  onChanged,
}: CourseHistoryModalProps) {
  const [activeTab, setActiveTab] = useState<'sessions' | 'payments'>('sessions');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  if (!course) return null;

  const payments = course.payments || [];
  const sessions = course.sessionsLog || [];

  async function handleDeleteSession(sessionId: string, sessionNum: number, paidAmount: number) {
    if (!course) return;
    const msg =
      paidAmount > 0
        ? `هل أنت متأكد من حذف سجل الجلسة رقم (${sessionNum})؟\nملاحظة: لو فيه دفعة مالية مسجلة معاها يمكنك حذفها من تبويب «سجل الدفعات والمقبوضات».`
        : `هل أنت متأكد من حذف سجل الجلسة رقم (${sessionNum})؟`;
    if (!window.confirm(msg)) return;
    setBusyId(sessionId);
    setActionError('');
    try {
      await adminApi.deleteDeviceSession(course.id, sessionId);
      onChanged?.();
    } catch (e) {
      setActionError((e as Error).message || 'تعذر حذف الجلسة.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeletePayment(paymentId: string, amount: number) {
    if (!course) return;
    if (
      !window.confirm(
        `هل أنت متأكد من حذف الدفعة المالية (${formatPrice(amount)} ج.م) وإعادتها للمتبقي؟`,
      )
    ) {
      return;
    }
    setBusyId(paymentId);
    setActionError('');
    try {
      await adminApi.deleteDevicePayment(course.id, paymentId);
      onChanged?.();
    } catch (e) {
      setActionError((e as Error).message || 'تعذر حذف الدفعة.');
    } finally {
      setBusyId(null);
    }
  }

  const progressPct =
    course.totalSessions > 0
      ? Math.min(100, Math.round((course.completedSessions / course.totalSessions) * 100))
      : 0;

  // Generate WhatsApp receipt message
  const whatsappMsg =
    `مرحباً ${course.patientName} 🌸\n` +
    `تحية طيبة من مركز المستقبل للتغذية وتنسيق القوام.\n\n` +
    `تفاصيل كورس ${course.packageTitle}:\n` +
    `• كود الاشتراك: ${course.reference}\n` +
    `• الجلسات المنفذة: ${course.completedSessions} من إجمالي ${course.totalSessions} جلسات (${progressPct}%)\n` +
    `• إجمالي قيمة الكورس: ${formatPrice(course.finalPrice)}\n` +
    `• إجمالي المسدد حتى الآن: ${formatPrice(course.paidAmount)}\n` +
    (course.remainingAmount > 0
      ? `• المتبقي على الاشتراك: ${formatPrice(course.remainingAmount)}\n\n` +
        `نسعد دائماً بزيارتك ومتابعة تقدمك نحو القوام المثالي! ✨`
      : `• تم سداد كامل قيمة الكورس بنجاح! شكراً لثقتك بنا ✨`);

  const waLink = whatsappUrl(course.patientPhone, whatsappMsg);

  const getMethodBadge = (method: string) => {
    switch (method) {
      case 'instapay':
        return (
          <span className="ds-pay-method-badge" style={{ color: '#059669', background: '#ecfdf5' }}>
            <Zap
              size={12}
              style={{ display: 'inline', verticalAlign: 'middle', marginLeft: '3px' }}
            />
            إنستاباي
          </span>
        );
      case 'vodafone_cash':
        return (
          <span className="ds-pay-method-badge" style={{ color: '#b91c1c', background: '#fef2f2' }}>
            <Smartphone
              size={12}
              style={{ display: 'inline', verticalAlign: 'middle', marginLeft: '3px' }}
            />
            فودافون كاش
          </span>
        );
      case 'card':
        return (
          <span className="ds-pay-method-badge" style={{ color: '#2563eb', background: '#eff6ff' }}>
            <CreditCard
              size={12}
              style={{ display: 'inline', verticalAlign: 'middle', marginLeft: '3px' }}
            />
            فيزا / بطاقة
          </span>
        );
      case 'cash':
      default:
        return (
          <span className="ds-pay-method-badge" style={{ color: '#1e293b', background: '#f1f5f9' }}>
            <Banknote
              size={12}
              style={{ display: 'inline', verticalAlign: 'middle', marginLeft: '3px' }}
            />
            كاش بالعيادة
          </span>
        );
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`ملف وسجل كورس: ${course.patientName}`}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem', direction: 'rtl' }}>
        {/* Luxury Medical Patient Dossier Header */}
        <div className="ds-dossier-head">
          <div className="ds-dossier-patient-row">
            <div className="ds-dossier-user-info">
              <div className="ds-dossier-avatar">{course.patientName.trim().charAt(0) || 'م'}</div>
              <div className="ds-dossier-meta">
                <h3>{course.patientName}</h3>
                <div className="ds-dossier-submeta">
                  <span className="phone-text">{course.patientPhone}</span>
                  {typeof course.patientFileNumber === 'number' && course.patientFileNumber > 0 && (
                    <>
                      <span>•</span>
                      <span className="code-badge">
                        ملف <bdi dir="ltr">#{course.patientFileNumber}</bdi>
                      </span>
                    </>
                  )}
                  <span>•</span>
                  <span className="code-badge">
                    كورس <bdi dir="ltr">#{course.reference}</bdi>
                  </span>
                  {course.startDate && (
                    <>
                      <span>•</span>
                      <span>
                        <Calendar
                          size={13}
                          style={{ display: 'inline', verticalAlign: 'middle', marginLeft: '2px' }}
                        />
                        بدأ في: {course.startDate}
                      </span>
                    </>
                  )}
                  {course.recordedByName && (
                    <>
                      <span>•</span>
                      <span>
                        <UserCheck
                          size={13}
                          style={{ display: 'inline', verticalAlign: 'middle', marginLeft: '2px' }}
                        />
                        سُجّل بواسطة: {course.recordedByName}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="ds-dossier-badges">
              <span className="ds-dossier-pkg-badge">{course.packageTitle}</span>
              <span
                className={`ds-dossier-status-pill ${course.status === 'completed' ? 'completed' : 'active'}`}
              >
                {course.status === 'completed' ? '✓ كورس مكتمل' : '● كورس نشط'}
              </span>
            </div>
          </div>

          {/* 4-Metric Summary Grid */}
          <div className="ds-dossier-metrics-grid">
            <div className="ds-dossier-metric-card">
              <span className="ds-dossier-metric-label">إجمالي الاتفاق</span>
              <span className="ds-dossier-metric-val">{formatPrice(course.finalPrice)}</span>
            </div>
            <div className="ds-dossier-metric-card">
              <span className="ds-dossier-metric-label">المسدد حتى الآن</span>
              <span className="ds-dossier-metric-val paid">{formatPrice(course.paidAmount)}</span>
            </div>
            <div className="ds-dossier-metric-card">
              <span className="ds-dossier-metric-label">المتبقي على الاشتراك</span>
              <span
                className={`ds-dossier-metric-val ${course.remainingAmount > 0 ? 'debt' : 'cleared'}`}
              >
                {course.remainingAmount > 0 ? formatPrice(course.remainingAmount) : 'خالص بالكامل '}
              </span>
            </div>
            <div className="ds-dossier-metric-card">
              <span className="ds-dossier-metric-label">الجلسات المنفذة</span>
              <span className="ds-dossier-metric-val">
                {course.completedSessions} من {course.totalSessions} جلسات
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="ds-dossier-nav-tabs">
          <button
            type="button"
            onClick={() => setActiveTab('sessions')}
            className={`ds-dossier-nav-tab ${activeTab === 'sessions' ? 'active' : ''}`}
          >
            <CalendarCheck size={16} />
            <span>سجل حضور الجلسات</span>
            <span className="tab-count">{sessions.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('payments')}
            className={`ds-dossier-nav-tab ${activeTab === 'payments' ? 'active' : ''}`}
          >
            <ReceiptText size={16} />
            <span>سجل الدفعات والمقبوضات</span>
            <span className="tab-count">{payments.length}</span>
          </button>
        </div>

        {actionError && (
          <div
            style={{
              padding: '0.65rem 0.9rem',
              borderRadius: '10px',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#b91c1c',
              fontSize: '0.84rem',
              fontWeight: 700,
            }}
          >
            {actionError}
          </div>
        )}

        {/* Tab 1: Sessions Log (Interactive Timeline Cards) */}
        {activeTab === 'sessions' && (
          <div className="ds-sessions-timeline">
            {sessions.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: '#94a3b8' }}>
                <CalendarCheck size={36} style={{ margin: '0 auto 0.5rem', opacity: 0.4 }} />
                <p style={{ margin: 0, fontWeight: 700 }}>
                  لم يتم تسجيل حضور أي جلسات لهذا الكورس حتى الآن.
                </p>
              </div>
            ) : (
              sessions.map((s, idx) => (
                <div key={s.id || idx} className="ds-session-timeline-card">
                  <div className="ds-session-right-block">
                    <div className="ds-session-num-badge">{s.sessionNumber}</div>
                    <div className="ds-session-details">
                      <div className="ds-session-date-time">
                        <Calendar size={14} color="#64748b" />
                        <span>{s.date}</span>
                      </div>
                      {(s.targetArea || s.recordedByName) && (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.4rem',
                            marginTop: '0.2rem',
                            flexWrap: 'wrap',
                          }}
                        >
                          {s.targetArea && (
                            <span className="ds-session-area-pill">{s.targetArea}</span>
                          )}
                          {s.recordedByName && (
                            <span className="ds-recorded-by-chip">
                              <UserCheck size={11} />
                              {s.recordedByName}
                            </span>
                          )}
                        </div>
                      )}
                      {s.notes && <span className="ds-session-notes-quote">«{s.notes}»</span>}
                    </div>
                  </div>

                  <div
                    className="ds-session-left-financial"
                    style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}
                  >
                    {s.paidAmount > 0 ? (
                      <span className="ds-session-paid-chip">
                        + تم سداد {formatPrice(s.paidAmount)}
                      </span>
                    ) : (
                      <span className="ds-session-no-pay-chip">حضور جلسة فقط</span>
                    )}
                    {s.id && (
                      <button
                        type="button"
                        className="ds-btn-icon-tiny danger ds-history-delete-btn"
                        title="حذف سجل هذه الجلسة"
                        disabled={busyId === s.id}
                        onClick={() => handleDeleteSession(s.id, s.sessionNumber, s.paidAmount)}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Tab 2: Payments Log (Receipt Cards) */}
        {activeTab === 'payments' && (
          <div className="ds-payments-timeline">
            {payments.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: '#94a3b8' }}>
                <ReceiptText size={36} style={{ margin: '0 auto 0.5rem', opacity: 0.4 }} />
                <p style={{ margin: 0, fontWeight: 700 }}>
                  لا توجد دفعات أو مقبوضات مسجلة حتى الآن.
                </p>
              </div>
            ) : (
              payments.map((p, idx) => (
                <div key={p.id || idx} className="ds-payment-receipt-card">
                  <div className="ds-payment-right-info">
                    <div className="ds-payment-receipt-title">
                      {p.notes ||
                        (p.sessionNumber
                          ? `سداد قسط جلسة رقم (${p.sessionNumber})`
                          : 'سداد قسط مالي')}
                    </div>
                    <div className="ds-payment-date-method">
                      <span>
                        {p.date} {p.time ? `(${p.time})` : ''}
                      </span>
                      <span>•</span>
                      {getMethodBadge(p.method)}
                      {p.recordedByName && (
                        <>
                          <span>•</span>
                          <span className="ds-recorded-by-chip">
                            <UserCheck size={11} />
                            {p.recordedByName}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <div className="ds-payment-left-amount">+ {formatPrice(p.amount)}</div>
                    {p.id && (
                      <button
                        type="button"
                        className="ds-btn-icon-tiny danger ds-history-delete-btn"
                        title="حذف هذه الدفعة"
                        disabled={busyId === p.id}
                        onClick={() => handleDeletePayment(p.id, p.amount)}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Dossier Footer Actions */}
        <div className="ds-dossier-footer">
          {onRenewCourse && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onRenewCourse(course);
              }}
              className="ds-btn-renew-course"
              title="تجديد الكورس أو بدء اشتراك شهر جديد لنفس المريض"
            >
              <RotateCw size={16} />
              <span>تجديد كورس / شهر جديد</span>
            </button>
          )}

          <div className="ds-dossier-actions-group">
            <a
              href={waLink}
              target="_blank"
              rel="noopener noreferrer"
              className="ds-btn-whatsapp-dossier"
              title="مشاركة كشف الحساب والإيصال عبر واتساب"
            >
              <WhatsAppIcon size={16} color="#15803d" />
              <span>إرسال كشف الحساب عبر واتساب</span>
            </a>

            <button
              type="button"
              onClick={() => window.print()}
              className="ds-btn-print"
              title="طباعة التقرير"
            >
              <Printer size={16} />
              <span>طباعة</span>
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

import type { AdminAppointment } from '@future/shared';
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock,
  FolderHeart,
  History,
  Printer,
  RefreshCw,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { StatusBadge } from '../../../components/StatusBadge';
import { SlotPicker } from '../../../components/appointments/SlotPicker';
import { WhatsAppIcon } from '../../../components/icons/WhatsAppIcon';
import { Button, Modal } from '../../../components/ui';
import { useCatalog } from '../../../hooks/useCatalog';
import {
  addDays,
  dateLabel,
  formatPrice,
  fullDateLabel,
  timeLabel,
  today,
  whatsappUrl,
} from '../../../lib/api';
import { adminApi } from '../../../lib/portal-api';
import { Notice } from '../components/Notice';
import { InBodyEditor } from '../patients/InBodyEditor';
import { PatientHistoryDrawer } from '../patients/PatientHistoryDrawer';
import { DietPrescriptionModal } from '../prescription/DietPrescriptionModal';
import type { ManualBookingPatient } from './ManualBooking';
import { DailyCaseBadge } from './DailyCaseBadge';

export function AppointmentReview({
  a,
  onClose,
  onDone,
  onRebook,
}: {
  a: AdminAppointment;
  onClose: () => void;
  onDone: () => void;
  onRebook?: (patient: ManualBookingPatient) => void;
}) {
  useEffect(() => {
    if (window.matchMedia('(max-width:1350px)').matches)
      document
        .querySelector('.appointment-review')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);
  const navigate = useNavigate();
  const { data } = useCatalog();
  const [mode, setMode] = useState('');
  const [reason, setReason] = useState('');
  const [date, setDate] = useState(a.reschedule?.date || addDays(today(), 1));
  const [time, setTime] = useState(a.reschedule?.time || '');
  const [paidPrice, setPaidPrice] = useState<string>(
    a.price !== null && a.price !== undefined ? String(a.price) : '',
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState('');

  useEffect(() => {
    setPaidPrice(a.price !== null && a.price !== undefined ? String(a.price) : '');
  }, [a.price]);
  const [prescriptionOpen, setPrescriptionOpen] = useState(false);
  const [patientHistoryOpen, setPatientHistoryOpen] = useState(false);
  const [visitsModalOpen, setVisitsModalOpen] = useState(false);
  const [inbodyOpen, setInbodyOpen] = useState(false);
  const [inbodyPatient, setInbodyPatient] = useState<{
    userId?: string;
    name: string;
    phone: string;
  } | null>(null);
  async function decide(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await adminApi.decision(a.reference, {
        action: mode,
        ...(reason ? { reason } : {}),
        ...(mode === 'reschedule' ? { date, time } : {}),
        ...(mode === 'complete' || mode === 'update_price'
          ? { price: paidPrice.trim() !== '' ? Number(paidPrice) : null }
          : {}),
      });
      setMode('');
      setSuccess('تم تحديث الموعد وحفظ الحالة بنجاح.');
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const labels: Record<string, string> = {
    approve: 'تأكيد الموعد',
    reject: 'رفض الطلب',
    cancel: 'إلغاء الموعد',
    reschedule: 'اعتماد وقت بديل',
    complete: 'تسجيل الزيارة مكتملة (حضور)',
    no_show: 'تسجيل عدم الحضور',
    decline_change: 'رفض طلب التغيير',
    update_price: 'تعديل رسوم الكشف',
    long_visit: 'كشف مطوّل (دورين)',
    single_visit: 'إرجاع لدور واحد',
  };
  // Turn mode only: a long visit holds this turn and the next one.
  const turnActions =
    typeof a.turnNumber === 'number' ? [(a.turnSpan || 1) > 1 ? 'single_visit' : 'long_visit'] : [];
  return (
    <aside className="appointment-review">
      <div className="between">
        <span className="kicker">تفاصيل الطلب</span>
        <button className="icon-button" aria-label="إغلاق تفاصيل الموعد" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      <h2>{a.name}</h2>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          flexWrap: 'wrap',
          margin: '6px 0 10px',
        }}
      >
        {typeof a.age === 'number' && a.age > 0 && (
          <span
            className="file-tag-pill"
            style={{ background: '#ecfdf5', color: '#065f46', borderColor: '#a7f3d0' }}
            title="السن / العمر"
          >
            {a.age} سنة
          </span>
        )}
        <DailyCaseBadge number={a.dailyCaseNumber} />
        {a.fileNumber && (
          <span className="file-tag-pill" dir="rtl" title="رقم الملف الطبي الدائم">
            ملف #{a.fileNumber}
          </span>
        )}
        <span className="ref-tag-pill" dir="ltr" title="كود الحجز">
          #{a.reference}
        </span>
        <span className={`user-type-tag ${a.userId ? 'is-user' : 'is-guest'}`}>
          {a.userId ? 'حساب مريض' : 'حجز ضيف'}
        </span>
        <span
          className="file-tag-pill"
          style={{
            background: a.bookingSource === 'admin' ? '#f0fdf4' : '#eff6ff',
            color: a.bookingSource === 'admin' ? '#166534' : '#1d4ed8',
            borderColor: a.bookingSource === 'admin' ? '#bbf7d0' : '#bfdbfe',
          }}
          title="مصدر تسجيل الحجز"
        >
          {a.bookingSource === 'admin' ? 'تسجيل إداري' : 'حجز من الموقع'}
        </span>
        {a.lastVisit && (
          <span
            className={`last-visit-badge is-${a.lastVisit.statusBadge}`}
            style={{ fontSize: '12px', padding: '3px 8.5px', borderRadius: '7px' }}
            title={
              a.lastVisit.hasPreviousVisit
                ? `آخر زيارة مسجلة: ${a.lastVisit.lastDate} (${a.lastVisit.serviceTitle || ''})`
                : 'أول زيارة مسجلة بالعيادة'
            }
          >
            {a.lastVisit.statusBadge === 'valid' && <CheckCircle2 size={12} />}
            {a.lastVisit.statusBadge === 'expired' && <AlertCircle size={12} />}
            {a.lastVisit.statusBadge === 'registered' && <UserCheck size={12} />}
            {a.lastVisit.statusBadge === 'new' && <UserPlus size={12} />}
            <span>
              {a.lastVisit.hasPreviousVisit
                ? `آخر زيارة: ${a.lastVisit.history?.[0]?.humanRelative || a.lastVisit.lastDate}`
                : a.lastVisit.isRegisteredPatient
                  ? 'أول زيارة بالجدول'
                  : 'أول كشف بالعيادة'}
            </span>
          </span>
        )}
      </div>
      <StatusBadge status={a.status} />
      <dl>
        <div className="review-stacked-row">
          <dt>الخدمة الطبية</dt>
          <dd>{a.serviceTitle}</dd>
        </div>
        <div>
          <dt>الموعد</dt>
          <dd>
            {dateLabel(a.date)}
            <br />
            {a.isQueueOnly
              ? 'طابور اليوم بدون ساعة محددة'
              : `${typeof a.turnNumber === 'number' ? 'حوالي ' : ''}${timeLabel(a.time)} · مدة الحجز: ${a.bookedDurationMinutes || a.plannedDurationMinutes || a.duration} دقيقة${(a.turnSpan || 1) > 1 ? ' (كشف مطوّل: دورين)' : ''}`}
            {a.overlapOverridden && (
              <span
                style={{ display: 'block', color: '#b45309', fontSize: '11.5px', fontWeight: 700 }}
              >
                تم تجاوز تعارض الموعد يدوياً
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt>رقم الهاتف</dt>
          <dd>
            <a href={'tel:' + a.phone}>
              <bdi dir="ltr">{a.phone}</bdi>
            </a>
          </dd>
        </div>
        <div>
          <dt>قيمة الخدمة وقت الطلب</dt>
          <dd
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            <span>{a.price === null ? 'تُحدد مع المركز' : formatPrice(a.price) + ' ج.م'}</span>
            <button
              type="button"
              className="icon-button"
              style={{
                padding: '3px 9px',
                fontSize: '12px',
                border: '1px solid var(--border, #cbd5e1)',
                borderRadius: '6px',
                background: 'var(--subtle, #f8fafc)',
                cursor: 'pointer',
              }}
              title="تعديل الرسوم أو تسجيل الخصم"
              onClick={() => {
                setPaidPrice(a.price !== null && a.price !== undefined ? String(a.price) : '');
                setReason('');
                setError('');
                setSuccess('');
                setMode('update_price');
              }}
            >
              تعديل السعر
            </button>
          </dd>
        </div>
      </dl>

      {/* زر سجل الزيارات والكشوفات السابقة */}
      <div style={{ margin: '14px 0 10px' }}>
        <button
          type="button"
          className="ar-history-card-btn pvh-view-modal-btn"
          onClick={() => setVisitsModalOpen(true)}
        >
          <span className="ar-history-start">
            <span className="ar-history-icon-badge">
              <History size={16} />
            </span>
            <span className="ar-history-label">سجل الزيارات والكشوفات السابقة</span>
          </span>
          <span className="ar-history-pill">
            <span>عرض السجل</span>
            <ArrowLeft size={13} />
          </span>
        </button>
      </div>

      {a.reschedule && (
        <div className="change-request">
          <RefreshCw size={18} />
          <span>
            تطلب تغيير الموعد إلى
            <br />
            <strong>
              {dateLabel(a.reschedule.date)} · {timeLabel(a.reschedule.time)}
            </strong>
          </span>
        </div>
      )}
      <Notice message={success} />
      {data && (
        <div className="whatsapp-templates-card">
          <div className="templates-header">
            <WhatsAppIcon size={18} color="#25D366" />
            <strong>إرسال رسالة واتساب للعميل بنقرة واحدة:</strong>
          </div>
          <div className="templates-actions">
            <a
              href={whatsappUrl(
                a.whatsapp || a.phone,
                `أهلاً بحضرتك ${a.name}، تم تأكيد موعدك في مركز المستقبل للتغذية (${a.serviceTitle}) يوم ${fullDateLabel(a.date)} الساعة ${timeLabel(a.time)}. عنوان المركز: ${data.clinic.address}. نتشرف بزيارتك.`,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="wa-pill-btn"
            >
              <span>تأكيد الموعد والعنوان</span>
              <ArrowLeft size={14} />
            </a>
            <a
              href={whatsappUrl(
                a.whatsapp || a.phone,
                `تذكير بالموعد: ننتظر تشريفك في مركز المستقبل للتغذية لموعدك (${a.serviceTitle}) يوم ${fullDateLabel(a.date)} الساعة ${timeLabel(a.time)}. للاستفسار أو التأكيد يُرجى الرد على هذه الرسالة.`,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="wa-pill-btn"
            >
              <span>تذكير بالموعد والتاريخ</span>
              <ArrowLeft size={14} />
            </a>
            <a
              href={whatsappUrl(
                a.whatsapp || a.phone,
                `أهلاً ${a.name}، إليك تفاصيل عنوان مركز المستقبل للتغذية والتخسيس: ${data.clinic.address}. مواعيد العمل: من 1 ظهراً إلى 8 مساءً. نسعد بخدمتك دائماً.`,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="wa-pill-btn"
            >
              <span>إرسال العنوان واللوكيشن</span>
              <ArrowLeft size={14} />
            </a>
          </div>
        </div>
      )}

      {/* أزرار الإجراءات السريرية في لوحة التفاصيل */}
      <div style={{ margin: '14px 0', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <button
          type="button"
          className="btn primary"
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            background: '#183d33',
            color: '#ffffff',
            padding: '10px 14px',
            borderRadius: '9px',
            fontWeight: 700,
            fontSize: '13.5px',
          }}
          onClick={() => {
            onClose();
            navigate(`/admin/patients/${a.userId || a.reference}`);
          }}
        >
          <FolderHeart size={16} />
          <span>فتح ملف وسجل المريض الشامل</span>
        </button>
        {onRebook && (
          <button
            type="button"
            className="btn outline"
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              background: '#f0fdf4',
              borderColor: '#86efac',
              color: '#166534',
              fontWeight: 700,
            }}
            onClick={() => {
              onClose();
              onRebook({
                name: a.name,
                phone: a.phone || a.whatsapp,
                userId: a.userId,
                fileNumber: a.fileNumber,
                age: a.age,
                lastVisit: a.lastVisit,
              });
            }}
          >
            <CalendarPlus size={16} />
            <span>حجز موعد جديد لهذا المريض</span>
          </button>
        )}
        <button
          type="button"
          className="btn outline"
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
          }}
          onClick={() => setPrescriptionOpen(true)}
        >
          <Printer size={16} />
          <span>كتابة وطباعة روشتة وبرنامج غذائي</span>
        </button>
      </div>
      <div className="review-decisions">
        {(['pending', 'expired'].includes(a.status)
          ? [
              'approve',
              ...turnActions,
              'reschedule',
              ...(a.reschedule ? ['decline_change'] : []),
              'reject',
            ]
          : a.status === 'confirmed'
            ? [
                ...turnActions,
                'reschedule',
                ...(a.reschedule ? ['decline_change'] : []),
                'complete',
                'no_show',
                'cancel',
              ]
            : []
        ).map((action) => (
          <Button
            key={action}
            icon={false}
            kind={
              action === 'approve'
                ? ''
                : action === 'reject' || action === 'cancel'
                  ? 'danger-outline'
                  : 'outline'
            }
            onClick={() => {
              setReason('');
              setError('');
              setSuccess('');
              setMode(action);
            }}
          >
            {labels[action]}
          </Button>
        ))}
      </div>
      <details className="review-history" open>
        <summary>سجل الموعد</summary>
        {a.history
          .slice()
          .reverse()
          .map((h, i) => (
            <div key={i}>
              <span className="dot" />
              <p>
                {h.message}
                <small>
                  {new Intl.DateTimeFormat('ar-EG', {
                    timeZone: 'Africa/Cairo',
                    dateStyle: 'short',
                    timeStyle: 'short',
                  }).format(new Date(h.at))}
                </small>
              </p>
            </div>
          ))}
      </details>
      <Modal
        open={!!mode}
        onClose={() => {
          if (!busy) setMode('');
        }}
        title={labels[mode] || 'تحديث الموعد'}
      >
        <form onSubmit={(e) => void decide(e)}>
          <fieldset disabled={busy}>
            {mode === 'reschedule' ? (
              <>
                <p>الوقت الأصلي يظل محجوزًا حتى نجاح النقل. الطلب الجديد يصبح مؤكدًا.</p>
                <SlotPicker
                  reference={a.reference}
                  admin
                  serviceId={a.serviceId}
                  date={date}
                  time={time}
                  onDate={setDate}
                  onTime={setTime}
                />
              </>
            ) : mode === 'complete' ? (
              <>
                <p>تسجيل حضور المريض وإتمام كشف الزيارة بالعيادة.</p>
                <div
                  style={{
                    margin: '14px 0',
                    padding: '12px',
                    background: 'var(--subtle, #f8fafc)',
                    borderRadius: '10px',
                    border: '1px solid var(--border)',
                  }}
                >
                  <label className="field" style={{ margin: 0 }}>
                    <span
                      style={{
                        fontWeight: 700,
                        fontSize: '14px',
                        display: 'block',
                        marginBottom: '6px',
                      }}
                    >
                      المبلغ المحصل / رسوم الكشف الفعلي (ج.م):
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <input
                        type="number"
                        min="0"
                        max="100000"
                        value={paidPrice}
                        onChange={(e) => setPaidPrice(e.target.value)}
                        placeholder="مثال: 200 أو 180"
                        style={{
                          padding: '10px 14px',
                          borderRadius: '8px',
                          border: '1px solid var(--border)',
                          fontSize: '15px',
                          fontWeight: 600,
                          width: '160px',
                        }}
                      />
                      <span style={{ fontSize: '14px', color: 'var(--muted)' }}>جنيه مصري</span>
                    </div>
                    <small
                      style={{
                        display: 'block',
                        marginTop: '6px',
                        color: 'var(--muted)',
                        fontSize: '12px',
                      }}
                    >
                      سيدخل هذا المبلغ فوراً في إيرادات اليوم وتحليلات العيادة البيانية ويظهر في سجل
                      المريض.
                    </small>
                  </label>
                </div>
              </>
            ) : mode === 'update_price' ? (
              <div style={{ margin: '14px 0' }}>
                <label className="field">
                  <span
                    style={{
                      fontWeight: 700,
                      fontSize: '14px',
                      display: 'block',
                      marginBottom: '6px',
                    }}
                  >
                    تعديل رسوم الخدمة أو الكشف (ج.م):
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input
                      type="number"
                      min="0"
                      max="100000"
                      value={paidPrice}
                      onChange={(e) => setPaidPrice(e.target.value)}
                      placeholder="المبلغ الجديد بالجنيه"
                      style={{
                        padding: '10px 14px',
                        borderRadius: '8px',
                        border: '1px solid var(--border)',
                        fontSize: '15px',
                        fontWeight: 600,
                        width: '160px',
                      }}
                    />
                    <span style={{ fontSize: '14px', color: 'var(--muted)' }}>جنيه مصري</span>
                  </div>
                </label>
              </div>
            ) : mode === 'no_show' ? (
              <p>يُسجل هذا القرار بعد انتهاء وقت الزيارة إذا لم يحضر المريض.</p>
            ) : mode === 'long_visit' ? (
              <p>
                الزيارة هتحجز الدور ده والدور اللي بعده، علشان الحالة متوقع تاخد وقت أطول. لو الدور
                اللي بعده محجوز لمريض تاني، مش هيتم التغيير.
              </p>
            ) : mode === 'single_visit' ? (
              <p>الزيارة هترجع لدور واحد، والدور التاني هيتفتح للحجز.</p>
            ) : (
              <p>سيظهر القرار فورًا في صفحة متابعة العميل.</p>
            )}
            {['reject', 'cancel', 'decline_change'].includes(mode) && (
              <label className="field">
                {mode === 'reject' || mode === 'decline_change'
                  ? 'سبب الرفض'
                  : 'سبب الإلغاء (اختياري)'}
                <textarea
                  required={mode === 'reject' || mode === 'decline_change'}
                  maxLength={250}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
            )}
            <Notice message={error} error />
            <div className="modal-actions">
              <Button disabled={busy || (mode === 'reschedule' && !time)}>
                {busy ? 'جاري الحفظ...' : 'تأكيد وحفظ القرار'}
              </Button>
              <Button type="button" kind="light" onClick={() => setMode('')}>
                رجوع
              </Button>
            </div>
          </fieldset>
        </form>
      </Modal>

      <DietPrescriptionModal
        open={prescriptionOpen}
        onClose={() => setPrescriptionOpen(false)}
        defaultData={{
          patientName: a.name,
          patientPhone: a.whatsapp || a.phone,
          date: a.date,
        }}
      />

      {patientHistoryOpen && (
        <PatientHistoryDrawer
          identifier={a.userId || a.whatsapp || a.phone}
          initialPatientName={a.name}
          onClose={() => setPatientHistoryOpen(false)}
          onOpenInBody={(p: { userId?: string; name: string; phone: string }) => {
            setInbodyPatient(p);
            setInbodyOpen(true);
          }}
          onOpenPrescription={() => {
            setPrescriptionOpen(true);
          }}
        />
      )}

      {/* نافذة سجل الزيارات والكشوفات السابقة الكاملة */}
      <Modal
        open={visitsModalOpen}
        onClose={() => setVisitsModalOpen(false)}
        title="سجل الزيارات والكشوفات السابقة للمريض"
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            maxHeight: '72vh',
            overflowY: 'auto',
            padding: '4px',
          }}
        >
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '12px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <strong style={{ fontSize: '15px', color: '#0f172a' }}>{a.name}</strong>
                {typeof a.age === 'number' && a.age > 0 && (
                  <span
                    className="file-tag-pill"
                    style={{ background: '#ecfdf5', color: '#065f46', borderColor: '#a7f3d0' }}
                  >
                    {a.age} سنة
                  </span>
                )}
                {a.fileNumber && <span className="file-tag-pill">ملف #{a.fileNumber}</span>}
              </div>
              <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                <bdi dir="ltr">{a.whatsapp || a.phone}</bdi>
              </div>
            </div>
            <span className="pvh-count-pill">
              {a.lastVisit?.history && a.lastVisit.history.length > 0
                ? `${a.lastVisit.history.length} زيارات سابقة مسجلة`
                : 'أول ميعاد مسجل'}
            </span>
          </div>

          {/* ملخص صلاحية الاستشارة الـ 30 يوماً داخل المودال */}
          {a.lastVisit && (
            <div
              className={`pvh-consultation-status-card is-${
                a.lastVisit.isConsultationValid
                  ? 'valid'
                  : a.lastVisit.hasPreviousVisit
                    ? 'expired'
                    : 'registered'
              }`}
            >
              {a.lastVisit.isConsultationValid ? (
                <>
                  <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
                  <div>
                    <strong>استشارة سارية ومتابعة مستحقة:</strong> متبقي للمريض{' '}
                    <strong>{a.lastVisit.daysRemaining} يوم</strong> في فترة الاستشارة المخفضة (70
                    ج.م).
                  </div>
                </>
              ) : a.lastVisit.hasPreviousVisit ? (
                <>
                  <AlertCircle size={18} style={{ flexShrink: 0 }} />
                  <div>
                    <strong>انتهت صلاحية المتابعة (+30 يوم):</strong> مر{' '}
                    <strong>{a.lastVisit.daysAgo} يوماً</strong> على آخر موعد مسجل، وأي حجز جديد
                    يُحاسب كـ <strong>«كشف واستشارة بالعيادة (200 ج.م)»</strong>.
                  </div>
                </>
              ) : (
                <>
                  <UserCheck size={18} style={{ flexShrink: 0 }} />
                  <div>
                    <strong>أول ميعاد مسجل بالعيادة:</strong> {fullDateLabel(a.date)} ·{' '}
                    {timeLabel(a.time)} ({a.serviceTitle})
                  </div>
                </>
              )}
            </div>
          )}

          {/* بطاقة آخر زيارة مسجلة بالتفصيل */}
          {a.lastVisit?.history && a.lastVisit.history.length > 0 && (
            <div className="pvh-last-visit-box">
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <CalendarDays size={14} color="#059669" />
                <span>
                  <strong>آخر زيارة مسجلة:</strong> {fullDateLabel(a.lastVisit.history[0].date)} (
                  {a.lastVisit.history[0].serviceTitle})
                </span>
              </div>
              <span className="pvh-rel-badge">{a.lastVisit.history[0].humanRelative}</span>
            </div>
          )}

          {a.lastVisit?.history && a.lastVisit.history.length > 0 ? (
            <div className="pvh-list">
              {a.lastVisit.history.map((item, idx) => (
                <div key={item.reference || idx} className="pvh-item-card">
                  <div className="pvh-item-top">
                    <div className="pvh-item-service">
                      <span className="pvh-item-num">#{idx + 1}</span>
                      <strong>{item.serviceTitle}</strong>
                    </div>
                    <span className={`pvh-status-chip is-${item.status}`}>
                      {item.status === 'completed' ? 'تم الحضور والكشف' : 'موعد مؤكد'}
                    </span>
                  </div>
                  <div className="pvh-item-meta">
                    <span className="pvh-meta-part">
                      <CalendarDays size={13} color="#475569" />
                      <span>{fullDateLabel(item.date)}</span>
                    </span>
                    <span className="pvh-meta-part">
                      <Clock size={13} color="#475569" />
                      <span dir="ltr">{timeLabel(item.time)}</span>
                    </span>
                    <span className="pvh-rel-badge">{item.humanRelative}</span>
                    {item.price !== null && item.price !== undefined && (
                      <span className="pvh-price-tag">{item.price} ج.م مسددة</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="pvh-list">
              <div className="pvh-item-card">
                <div className="pvh-item-top">
                  <div className="pvh-item-service">
                    <span className="pvh-item-num">#1</span>
                    <strong>{a.serviceTitle}</strong>
                  </div>
                  <StatusBadge status={a.status} />
                </div>
                <div className="pvh-item-meta">
                  <span className="pvh-meta-part">
                    <CalendarDays size={13} color="#475569" />
                    <span>{fullDateLabel(a.date)}</span>
                  </span>
                  <span className="pvh-meta-part">
                    <Clock size={13} color="#475569" />
                    <span dir="ltr">{timeLabel(a.time)}</span>
                  </span>
                  <span className="pvh-rel-badge">أول ميعاد مسجل</span>
                  {a.price !== null && a.price !== undefined && (
                    <span className="pvh-price-tag">{formatPrice(a.price)} ج.م</span>
                  )}
                </div>
              </div>
            </div>
          )}

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              flexWrap: 'wrap',
              gap: '8px',
              marginTop: '8px',
            }}
          >
            {onRebook && (
              <Button
                icon={false}
                onClick={() => {
                  setVisitsModalOpen(false);
                  onClose();
                  onRebook({
                    name: a.name,
                    phone: a.phone || a.whatsapp,
                    userId: a.userId,
                    fileNumber: a.fileNumber,
                    age: a.age,
                    lastVisit: a.lastVisit,
                  });
                }}
                style={{ gap: '7px' }}
              >
                <CalendarPlus size={16} />
                <span>حجز موعد جديد</span>
              </Button>
            )}
            <Button kind="outline" icon={false} onClick={() => setVisitsModalOpen(false)}>
              إغلاق النافذة
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={inbodyOpen}
        onClose={() => setInbodyOpen(false)}
        title="تسجيل فحص InBody جديد للمريض"
      >
        <InBodyEditor
          defaultPatient={
            inbodyPatient || {
              name: a.name,
              phone: a.whatsapp || a.phone,
              userId: a.userId || undefined,
            }
          }
          onSaved={() => {
            setInbodyOpen(false);
          }}
        />
      </Modal>
    </aside>
  );
}

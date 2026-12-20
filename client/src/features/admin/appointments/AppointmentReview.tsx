import type { AdminAppointment, PatientDeletePreview } from '@future/shared';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock,
  FolderHeart,
  History,
  Pencil,
  Printer,
  RefreshCw,
  Trash2,
  UserCheck,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { StatusBadge } from '../../../components/StatusBadge';
import { SlotPicker } from '../../../components/appointments/SlotPicker';
import { WhatsAppIcon } from '../../../components/icons/WhatsAppIcon';
import { Button, ErrorState, Loading, Modal } from '../../../components/ui';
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
import { VisitPriceControl } from './VisitPriceControl';

export function AppointmentReview({
  a,
  onClose,
  onDone,
  onRebook,
  onDeleted,
}: {
  a: AdminAppointment;
  onClose: () => void;
  onDone: () => void;
  onRebook?: (patient: ManualBookingPatient) => void;
  onDeleted?: (deleted: AdminAppointment, scope: 'case' | 'appointment') => void;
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
  const [targetServiceId, setTargetServiceId] = useState<string>(a.serviceId);
  const activeSub = a.lastVisit?.activeSubscription || null;
  const [applyActiveSubOnComplete, setApplyActiveSubOnComplete] = useState<boolean>(
    Boolean(!a.subscriptionId && activeSub && a.serviceId !== 'monthly'),
  );
  const availableCredit = typeof a.patientCreditBalance === 'number' ? a.patientCreditBalance : 0;
  const [usePatientCredit, setUsePatientCredit] = useState<boolean>(availableCredit > 0);
  const [actualHandedCash, setActualHandedCash] = useState<string>('');
  const [inlineCreditOpen, setInlineCreditOpen] = useState(false);
  const [inlineCreditAction, setInlineCreditAction] = useState<'add' | 'deduct'>('add');
  const [inlineCreditAmount, setInlineCreditAmount] = useState('');
  const [inlineCreditNote, setInlineCreditNote] = useState('');
  const [inlineCreditBusy, setInlineCreditBusy] = useState(false);
  const [inlineCreditError, setInlineCreditError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState('');

  const activeSubSessionPrice = activeSub
    ? activeSub.paymentMode === 'per_session'
      ? (activeSub.perSessionPrice ?? 70)
      : 0
    : 0;

  useEffect(() => {
    setUsePatientCredit(availableCredit > 0);
    setActualHandedCash('');
    setInlineCreditOpen(false);
    setTargetServiceId(a.serviceId);
    if (a.subscriptionId) {
      const subFee =
        a.price !== null && a.price !== undefined
          ? a.price
          : activeSub?.paymentMode === 'per_session'
            ? (activeSub.perSessionPrice ?? 70)
            : 0;
      setPaidPrice(String(subFee));
      setApplyActiveSubOnComplete(false);
    } else if (activeSub && a.serviceId !== 'monthly') {
      setApplyActiveSubOnComplete(true);
      setPaidPrice(String(activeSubSessionPrice));
    } else {
      setApplyActiveSubOnComplete(false);
      if (a.serviceId === 'monthly' && (a.price === null || a.price === undefined)) {
        setPaidPrice('70');
      } else {
        setPaidPrice(a.price !== null && a.price !== undefined ? String(a.price) : '');
      }
    }
  }, [a.reference, a.price, a.subscriptionId, a.serviceId, activeSub?.id, activeSubSessionPrice]);
  const [prescriptionOpen, setPrescriptionOpen] = useState(false);
  const [patientHistoryOpen, setPatientHistoryOpen] = useState(false);
  const [visitsModalOpen, setVisitsModalOpen] = useState(false);
  const [deleteMode, setDeleteMode] = useState<'case' | 'appointment' | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [inbodyOpen, setInbodyOpen] = useState(false);

  const casePreviewQuery = useQuery<PatientDeletePreview>({
    queryKey: ['admin', 'appointment-case-delete-preview', a.reference],
    queryFn: () => adminApi.appointmentCaseDeletePreview(a.reference),
    enabled: deleteMode === 'case',
    staleTime: 0,
  });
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
      const numericVisitPrice = paidPrice.trim() !== '' ? Number(paidPrice) : 0;
      const computedCreditUsed =
        mode === 'complete' && usePatientCredit && availableCredit > 0 && numericVisitPrice > 0
          ? Math.min(availableCredit, numericVisitPrice)
          : 0;
      const netCashDue = Math.max(0, numericVisitPrice - computedCreditUsed);
      const handedNum = actualHandedCash.trim() !== '' ? Number(actualHandedCash) : null;
      const computedCreditAdded =
        mode === 'complete' && handedNum !== null && Number.isFinite(handedNum) && handedNum > netCashDue
          ? Math.round((handedNum - netCashDue) * 100) / 100
          : 0;

      await adminApi.decision(a.reference, {
        action: mode,
        ...(reason ? { reason } : {}),
        ...(mode === 'reschedule' ? { date, time } : {}),
        ...(mode === 'complete' || mode === 'update_price' || mode === 'change_service'
          ? { price: paidPrice.trim() !== '' ? Number(paidPrice) : null }
          : {}),
        ...(mode === 'change_service' ? { serviceId: targetServiceId } : {}),
        ...(mode === 'complete' && !a.subscriptionId && applyActiveSubOnComplete && activeSub
          ? { useSubscriptionId: activeSub.id }
          : {}),
        ...(computedCreditUsed > 0 ? { creditUsed: computedCreditUsed } : {}),
        ...(computedCreditAdded > 0 ? { creditAdded: computedCreditAdded } : {}),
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
  async function handleConfirmDelete() {
    if (!deleteMode) return;
    setDeleteError('');
    setDeleteBusy(true);
    try {
      if (deleteMode === 'case') {
        await adminApi.deleteAppointmentCase(a.reference);
      } else {
        await adminApi.deleteAppointment(a.reference);
      }
      const executedMode = deleteMode;
      setDeleteMode(null);
      onClose();
      onDone();
      onDeleted?.(a, executedMode);
    } catch (err) {
      setDeleteError((err as Error).message || 'تعذر إتمام الحذف.');
    } finally {
      setDeleteBusy(false);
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
    change_service: 'تعديل نوع الزيارة / الخدمة',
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
        {a.subscriptionId && (
          <span
            className="file-tag-pill"
            style={{ background: '#ecfdf5', color: '#047857', borderColor: '#6ee7b7' }}
            title="موعد مرتبط باشتراك شهري / باقة متابعة"
          >
            {a.subscriptionTitle || 'ضمن الاشتراك'}
            {a.subscriptionSessionNumber ? ` · جلسة ${a.subscriptionSessionNumber}` : ''}
          </span>
        )}
        {!a.subscriptionId && activeSub && (
          <span
            className="file-tag-pill"
            style={{ background: '#f0fdf4', color: '#166534', borderColor: '#bbf7d0' }}
            title="اشتراك نشط متاح للخصم"
          >
            اشتراك نشط · متبقي {activeSub.remainingSessions}/{activeSub.sessionsTotal}
          </span>
        )}
        <span
          className="file-tag-pill"
          style={{
            background: a.bookingSource === 'admin' ? '#f0fdf4' : '#eff6ff',
            color: a.bookingSource === 'admin' ? '#166534' : '#1d4ed8',
            borderColor: a.bookingSource === 'admin' ? '#bbf7d0' : '#bfdbfe',
          }}
          title="مصدر تسجيل الحجز"
        >
          {a.bookingSource === 'admin'
            ? a.recordedByName
              ? `تسجيل إداري · ${a.recordedByName}`
              : 'تسجيل إداري'
            : 'حجز من الموقع'}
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
      {/* Quick Patient Credit Wallet Bar right inside Details (no need to open medical file) */}
      {(a.userId || a.phone) && (
        <div
          style={{
            margin: '12px 0 6px',
            padding: '12px 14px',
            borderRadius: '12px',
            background: availableCredit > 0 ? '#f4f8f4' : '#f8faf8',
            border: `1.5px solid ${availableCredit > 0 ? '#b7d7c2' : '#dbe6d5'}`,
            boxShadow: '0 1px 4px rgba(20, 55, 34, 0.04)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  background: availableCredit > 0 ? '#e7f3ea' : '#edf2ed',
                  color: '#14442a',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Wallet size={18} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#3b5a45' }}>
                  محفظة ورصيد المريض
                </span>
                <strong
                  style={{
                    fontSize: '15.5px',
                    fontWeight: 900,
                    color: '#143722',
                  }}
                >
                  {formatPrice(availableCredit)}
                </strong>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setInlineCreditOpen((prev) => !prev);
                setInlineCreditError('');
                setInlineCreditAmount('');
                setInlineCreditNote('');
                setInlineCreditAction('add');
              }}
              style={{
                padding: '7px 12px',
                borderRadius: '9px',
                border: `1.5px solid ${inlineCreditOpen ? '#14442a' : '#b7d7c2'}`,
                background: inlineCreditOpen ? '#14442a' : '#ffffff',
                color: inlineCreditOpen ? '#ffffff' : '#14442a',
                fontSize: '12.5px',
                fontWeight: 800,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              {inlineCreditOpen ? 'إغلاق' : 'إضافة / خصم رصيد'}
            </button>
          </div>

          {inlineCreditOpen && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                paddingTop: '10px',
                borderTop: '1px solid #dbe6d5',
              }}
            >
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setInlineCreditAction('add')}
                  style={{
                    flex: 1,
                    padding: '8px 10px',
                    borderRadius: '9px',
                    border:
                      inlineCreditAction === 'add' ? '1.5px solid #14442a' : '1px solid #dbe6d5',
                    background: inlineCreditAction === 'add' ? '#e7f3ea' : '#ffffff',
                    color: inlineCreditAction === 'add' ? '#143722' : '#3b5a45',
                    fontSize: '12.5px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  + إضافة باقي للمريض
                </button>
                <button
                  type="button"
                  disabled={availableCredit <= 0}
                  onClick={() => setInlineCreditAction('deduct')}
                  style={{
                    flex: 1,
                    padding: '8px 10px',
                    borderRadius: '9px',
                    border:
                      inlineCreditAction === 'deduct' ? '1.5px solid #b45309' : '1px solid #dbe6d5',
                    background: inlineCreditAction === 'deduct' ? '#fef3c7' : '#ffffff',
                    color: inlineCreditAction === 'deduct' ? '#92400e' : '#3b5a45',
                    fontSize: '12.5px',
                    fontWeight: 800,
                    cursor: availableCredit <= 0 ? 'not-allowed' : 'pointer',
                    opacity: availableCredit <= 0 ? 0.5 : 1,
                  }}
                >
                  - خصم / رد رصيد
                </button>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  step="any"
                  value={inlineCreditAmount}
                  onChange={(e) => setInlineCreditAmount(e.target.value)}
                  placeholder="المبلغ (مثال: 30)"
                  style={{
                    flex: '1 1 145px',
                    minWidth: '145px',
                    padding: '8px 11px',
                    borderRadius: '9px',
                    border: '1.5px solid #dbe6d5',
                    background: '#ffffff',
                    fontSize: '13.5px',
                    fontWeight: 800,
                    color: '#143722',
                    boxSizing: 'border-box',
                  }}
                />
                <input
                  type="text"
                  value={inlineCreditNote}
                  onChange={(e) => setInlineCreditNote(e.target.value)}
                  placeholder="السبب (اختياري)"
                  style={{
                    flex: '2 1 160px',
                    minWidth: '150px',
                    padding: '8px 11px',
                    borderRadius: '9px',
                    border: '1.5px solid #dbe6d5',
                    background: '#ffffff',
                    fontSize: '13px',
                    color: '#143722',
                    boxSizing: 'border-box',
                  }}
                />
                <button
                  type="button"
                  disabled={inlineCreditBusy}
                  onClick={async () => {
                    const amt = Number(inlineCreditAmount);
                    if (!Number.isFinite(amt) || amt <= 0) {
                      setInlineCreditError('يرجى كتابة مبلغ صحيح أكبر من صفر.');
                      return;
                    }
                    setInlineCreditBusy(true);
                    setInlineCreditError('');
                    try {
                      await adminApi.adjustPatientCredit(a.userId || a.phone, {
                        action: inlineCreditAction,
                        amount: amt,
                        note: inlineCreditNote.trim() || undefined,
                        patientName: a.name,
                      });
                      setInlineCreditOpen(false);
                      setInlineCreditAmount('');
                      setInlineCreditNote('');
                      onDone();
                    } catch (err) {
                      setInlineCreditError((err as Error).message || 'تعذر حفظ الرصيد.');
                    } finally {
                      setInlineCreditBusy(false);
                    }
                  }}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '9px',
                    border: 'none',
                    background: '#14442a',
                    color: '#ffffff',
                    fontSize: '13px',
                    fontWeight: 800,
                    cursor: inlineCreditBusy ? 'not-allowed' : 'pointer',
                  }}
                >
                  {inlineCreditBusy ? 'جاري الحفظ...' : 'حفظ الرصيد'}
                </button>
              </div>
              {inlineCreditError && (
                <div style={{ color: '#be123c', fontSize: '12.5px', fontWeight: 700 }}>
                  {inlineCreditError}
                </div>
              )}
            </div>
          )}
        </div>
      )}
      <dl>
        <div className="review-stacked-row">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              width: '100%',
              flexWrap: 'wrap',
            }}
          >
            <dt>الخدمة الطبية</dt>
            {['pending', 'confirmed', 'completed'].includes(a.status) && (
              <button
                type="button"
                className="icon-button"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '4px 10px',
                  fontSize: '12px',
                  fontWeight: 700,
                  color: '#14442a',
                  border: '1px solid #b7d7c2',
                  borderRadius: '7px',
                  background: '#ffffff',
                  cursor: 'pointer',
                }}
                title="تصحيح نوع الزيارة بين كشف وإعادة أو باقة متابعة"
                onClick={() => {
                  setTargetServiceId(a.serviceId);
                  setPaidPrice(
                    a.subscriptionId && a.price === 0
                      ? '0'
                      : a.price !== null && a.price !== undefined
                        ? String(a.price)
                        : '',
                  );
                  setReason('');
                  setError('');
                  setSuccess('');
                  setMode('change_service');
                }}
              >
                <Pencil size={12} />
                <span>تعديل نوع الزيارة</span>
              </button>
            )}
          </div>
          <dd>
            {a.subscriptionId && a.serviceId !== 'monthly'
              ? `تكملة ${a.subscriptionTitle || 'باقة المتابعة الشهرية'}${a.subscriptionSessionNumber ? ` (جلسة ${a.subscriptionSessionNumber})` : ' (ضمن الاشتراك)'} — ${a.serviceTitle}`
              : a.serviceTitle}
          </dd>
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
        {a.recordedByName && (
          <div>
            <dt>سُجّل بواسطة</dt>
            <dd>{a.recordedByName}</dd>
          </div>
        )}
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
            <span>
              {a.subscriptionId && a.price === 0
                ? '0 ج.م (ضمن الاشتراك الشهري)'
                : a.subscriptionId && typeof a.price === 'number' && a.price > 0
                  ? `${formatPrice(a.price)} ج.م (جلسة ضمن الاشتراك)`
                  : a.price === 0
                    ? 'بالمجان (0 ج.م)'
                    : a.price === null
                      ? 'تُحدد مع المركز'
                      : formatPrice(a.price) + ' ج.م'}
            </span>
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
      <div style={{ margin: '10px 0 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <button
          type="button"
          className="btn-review-delete-appt"
          onClick={() => {
            setDeleteError('');
            setDeleteMode('case');
          }}
        >
          <Trash2 size={15} />
          <span>حذف الحالة بالكامل من السيستم</span>
        </button>
        <button
          type="button"
          className="btn-review-delete-single"
          onClick={() => {
            setDeleteError('');
            setDeleteMode('appointment');
          }}
        >
          <Trash2 size={13} />
          <span>حذف هذا الموعد فقط (#{a.reference})</span>
        </button>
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
                {a.subscriptionId ? (
                  <div
                    style={{
                      margin: '10px 0',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: '#ecfdf5',
                      border: '1px solid #86efac',
                      color: '#065f46',
                      fontSize: '13px',
                      fontWeight: 700,
                    }}
                  >
                    {Number(paidPrice) > 0 || activeSub?.paymentMode === 'per_session'
                      ? `✅ هذه الزيارة تابعة لاشتراك «${a.subscriptionTitle || 'المتابعة الشهرية'}» — سيتم خصم جلسة من رصيد الاشتراك وتحصيل رسوم الجلسة (${paidPrice || activeSubSessionPrice || 70} ج.م) في إيرادات الاشتراكات.`
                      : `✅ هذه الزيارة تابعة لاشتراك «${a.subscriptionTitle || 'المتابعة الشهرية'}» — سيتم خصم جلسة من رصيد الاشتراك تلقائياً عند التأكيد (0 ج.م إضافي).`}
                  </div>
                ) : activeSub && a.serviceId !== 'monthly' ? (
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '9px',
                      margin: '10px 0',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: applyActiveSubOnComplete ? '#ecfdf5' : '#f8fafc',
                      border: `1.5px solid ${applyActiveSubOnComplete ? '#6ee7b7' : '#cbd5e1'}`,
                      color: '#065f46',
                      fontSize: '13px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={applyActiveSubOnComplete}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setApplyActiveSubOnComplete(checked);
                        setPaidPrice(
                          checked
                            ? String(activeSubSessionPrice)
                            : a.price !== null && a.price !== undefined
                              ? String(a.price)
                              : '',
                        );
                      }}
                      style={{ marginTop: '3px', width: '17px', height: '17px' }}
                    />
                    <span>
                      المريض مشترك في «{activeSub.programTitle}» (متبقي {activeSub.remainingSessions}{' '}
                      من {activeSub.sessionsTotal} جلسات) — احتساب هذه الزيارة ضمن الاشتراك (
                      {activeSubSessionPrice > 0
                        ? `${formatPrice(activeSubSessionPrice)} ج.م رسوم الجلسة وخصم جلسة`
                        : '0 ج.م وخصم جلسة'}
                      )
                    </span>
                  </label>
                ) : a.serviceId === 'monthly' ? (
                  <div
                    style={{
                      margin: '10px 0',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: '#eff6ff',
                      border: '1px solid #bfdbfe',
                      color: '#1e40af',
                      fontSize: '12.5px',
                      fontWeight: 700,
                    }}
                  >
                    💡 سيتم تفعيل اشتراك «{a.serviceTitle}» (4 جلسات) للمريض تلقائياً واحتساب
                    الجلسة الأولى (1 من 4)، مع تسجيل المبلغ المحصّل لهذه الجلسة في إيراد الاشتراكات
                    دون تكراره في التقارير.
                  </div>
                ) : null}
                <div style={{ margin: '14px 0' }}>
                  <VisitPriceControl
                    value={paidPrice}
                    onChange={setPaidPrice}
                    catalogPrice={(() => {
                      if (a.subscriptionId || applyActiveSubOnComplete) {
                        return activeSub?.paymentMode === 'per_session'
                          ? (activeSub.perSessionPrice ?? 70)
                          : (a.price ?? 70);
                      }
                      const svc = data?.services.find((s) => s.id === a.serviceId);
                      if (svc?.id === 'monthly') {
                        return Math.round(((svc.price ?? 280) / Math.max(1, svc.sessions || 4)) * 100) / 100;
                      }
                      return svc?.price ?? a.price;
                    })()}
                    label="المبلغ المحصل / رسوم الكشف الفعلي (ج.م):"
                    helper="سيدخل هذا المبلغ (أو 0 ج.م لو مجاناً) في إيرادات اليوم وتحليلات العيادة ويظهر في سجل المريض."
                    disabled={busy}
                  />
                </div>

                {/* Patient Credit Balance & Overpayment-to-Credit */}
                <div
                  style={{
                    margin: '10px 0 14px',
                    padding: '12px 14px',
                    borderRadius: '12px',
                    background: '#f8fafc',
                    border: '1.5px solid #e2e8f0',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  {availableCredit > 0 && (
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '8px 10px',
                        borderRadius: '9px',
                        background: usePatientCredit ? '#ecfdf5' : '#ffffff',
                        border: `1.5px solid ${usePatientCredit ? '#6ee7b7' : '#cbd5e1'}`,
                        cursor: 'pointer',
                        fontSize: '13px',
                        fontWeight: 800,
                        color: '#065f46',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={usePatientCredit}
                        onChange={(e) => setUsePatientCredit(e.target.checked)}
                        style={{ width: '16px', height: '16px' }}
                      />
                      <span>
                        خصم من رصيد المريض المتاح ({formatPrice(availableCredit)}) — المطلوب نقداً:{' '}
                        {formatPrice(
                          Math.max(
                            0,
                            (Number(paidPrice) || 0) -
                              (usePatientCredit
                                ? Math.min(availableCredit, Number(paidPrice) || 0)
                                : 0),
                          ),
                        )}
                      </span>
                    </label>
                  )}

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <span style={{ fontSize: '12.5px', fontWeight: 800, color: '#334155' }}>
                      لو المريض دفع مبلغ زيادة للمرة الجاية (اختياري):
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <input
                        type="number"
                        min={0}
                        max={100000}
                        value={actualHandedCash}
                        onChange={(e) => setActualHandedCash(e.target.value)}
                        placeholder="المبلغ المدفوع فعلياً (مثال: 100)"
                        disabled={busy}
                        style={{
                          padding: '7px 10px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '13.5px',
                          fontWeight: 700,
                          width: '210px',
                        }}
                      />
                      {(() => {
                        const visitFee = Number(paidPrice) || 0;
                        const used =
                          usePatientCredit && availableCredit > 0
                            ? Math.min(availableCredit, visitFee)
                            : 0;
                        const due = Math.max(0, visitFee - used);
                        const handed = actualHandedCash.trim() !== '' ? Number(actualHandedCash) : 0;
                        if (handed > due) {
                          return (
                            <span style={{ fontSize: '12.5px', fontWeight: 800, color: '#059669' }}>
                              ✅ سيتم إضافة {formatPrice(handed - due)} لرصيد المريض للمرة القادمة
                            </span>
                          );
                        }
                        return null;
                      })()}
                    </div>
                  </div>
                </div>
              </>
            ) : mode === 'change_service' ? (
              <div style={{ margin: '10px 0 14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <p style={{ margin: 0, fontSize: '13.5px', color: '#3b5a45', lineHeight: 1.6 }}>
                  اختاري نوع الزيارة الصحيح (مثلاً التحويل بين <strong>كشف واستشارة</strong> و
                  <strong>إعادة كشف</strong>)، وسيتم تحديث السعر والتقارير تلقائياً.
                </p>
                <div
                  role="radiogroup"
                  aria-label="اختيار نوع الزيارة الجديد"
                  style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}
                >
                  {(data?.services || [])
                    .filter((s) => !(a.subscriptionId && a.serviceId !== 'monthly' && s.id === 'monthly'))
                    .map((s) => {
                      const isChosen = targetServiceId === s.id;
                      const isCurrent = a.serviceId === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          role="radio"
                          aria-checked={isChosen}
                          onClick={() => {
                            setTargetServiceId(s.id);
                            if (a.subscriptionId && a.serviceId !== 'monthly') {
                              setPaidPrice('0');
                            } else {
                              setPaidPrice(
                                s.price !== null && s.price !== undefined ? String(s.price) : '',
                              );
                            }
                          }}
                          style={{
                            width: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '10px',
                            padding: '11px 13px',
                            borderRadius: '10px',
                            border: isChosen ? '2px solid #14442a' : '1.5px solid #dce6d5',
                            background: isChosen ? '#f0fdf4' : '#ffffff',
                            color: '#143722',
                            textAlign: 'right',
                            cursor: 'pointer',
                            boxSizing: 'border-box',
                          }}
                        >
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                            <span style={{ fontWeight: 800, fontSize: '13.5px' }}>{s.title}</span>
                            <span style={{ fontSize: '11.5px', color: '#587562' }}>
                              المدة: {s.duration} دقيقة
                              {isCurrent ? ' · النوع المسجل حالياً' : ''}
                            </span>
                          </div>
                          <span
                            style={{
                              flexShrink: 0,
                              padding: '4px 9px',
                              borderRadius: '999px',
                              fontSize: '12px',
                              fontWeight: 800,
                              background: isChosen ? '#14442a' : '#eef5eb',
                              color: isChosen ? '#ffffff' : '#14442a',
                            }}
                          >
                            {a.subscriptionId && a.serviceId !== 'monthly'
                              ? 'ضمن الباقة'
                              : `${formatPrice(s.price)} ج.م`}
                          </span>
                        </button>
                      );
                    })}
                </div>
                {!(a.subscriptionId && a.serviceId !== 'monthly') && (
                  <VisitPriceControl
                    value={paidPrice}
                    onChange={setPaidPrice}
                    catalogPrice={data?.services.find((s) => s.id === targetServiceId)?.price}
                    label="السعر بعد التعديل أو الخصم (ج.م):"
                    helper="تقدر تحدد السعر الرسمي أو تعمل خصم أو تخلي الزيارة بالمجان (0 ج.م)."
                    disabled={busy}
                  />
                )}
                {a.serviceId === 'monthly' && targetServiceId !== 'monthly' && a.subscriptionId && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: '#fffbeb',
                      border: '1px solid #fde68a',
                      color: '#92400e',
                      fontSize: '12.5px',
                      fontWeight: 700,
                    }}
                  >
                    تنبيه: سيتم إلغاء باقة المتابعة الشهرية المرتبطة بهذا الموعد تلقائياً (طالما لم
                    تُستخدم منها جلسات أخرى).
                  </div>
                )}
                {a.serviceId !== 'monthly' && targetServiceId === 'monthly' && !a.subscriptionId && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: '#eff6ff',
                      border: '1px solid #bfdbfe',
                      color: '#1e40af',
                      fontSize: '12.5px',
                      fontWeight: 700,
                    }}
                  >
                    💡 سيتم إنشاء وربط اشتراك «برنامج متابعة شهرية» تلقائياً لهذا الموعد وتحديث
                    التقارير دون تكرار الإيراد.
                  </div>
                )}
              </div>
            ) : mode === 'update_price' ? (
              <div style={{ margin: '14px 0' }}>
                <VisitPriceControl
                  value={paidPrice}
                  onChange={setPaidPrice}
                  catalogPrice={data?.services.find((s) => s.id === a.serviceId)?.price ?? a.price}
                  label="تعديل رسوم الخدمة أو عمل خصم / مجاناً (ج.م):"
                  helper="تقدر تختار السعر الرسمي أو خصم 50% أو بالمجان (0 ج.م) أو تكتب أي مبلغ خاص."
                  disabled={busy}
                />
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
        open={Boolean(deleteMode)}
        onClose={() => {
          if (!deleteBusy) setDeleteMode(null);
        }}
        title={
          deleteMode === 'case'
            ? 'تأكيد حذف الحالة بالكامل من السيستم'
            : 'تأكيد حذف هذا الموعد فقط'
        }
      >
        <div className="delete-confirm-modal-body">
          {deleteMode === 'case' ? (
            <>
              <div className="delete-patient-header-card">
                <div className="delete-patient-avatar" aria-hidden="true">
                  {a.name.slice(0, 1)}
                </div>
                <div className="delete-patient-meta">
                  <div className="delete-patient-name-row">
                    <strong>{a.name}</strong>
                    {a.fileNumber ? (
                      <span className="file-tag-pill" dir="rtl">
                        ملف #{a.fileNumber}
                      </span>
                    ) : (
                      <span className="user-type-tag is-guest">
                        {a.userId ? 'حساب مريض' : 'حالة ضيف'}
                      </span>
                    )}
                  </div>
                  <bdi dir="ltr" className="delete-patient-phone">
                    {a.phone || a.whatsapp}
                  </bdi>
                </div>
              </div>

              {casePreviewQuery.isPending ? (
                <Loading label="جاري حصر جميع المواعيد والسجلات المرتبطة بهذه الحالة..." />
              ) : casePreviewQuery.error ? (
                <ErrorState
                  message={
                    (casePreviewQuery.error as Error).message || 'تعذر تحميل تفاصيل الحالة.'
                  }
                  onRetry={() => void casePreviewQuery.refetch()}
                />
              ) : casePreviewQuery.data ? (
                (() => {
                  const preview = casePreviewQuery.data;
                  const s = preview.summary;
                  return (
                    <>
                      <div className="delete-warning-banner">
                        <AlertCircle size={18} style={{ flexShrink: 0 }} />
                        <div>
                          <strong>تنبيه هام:</strong> سيتم حذف هذه الحالة بالكامل من قائمة المواعيد
                          والسيستم نهائياً (
                          {preview.patient.hasAccount
                            ? 'بما في ذلك حساب الدخول والملف الطبي و'
                            : ''}
                          <strong>{s.totalLinkedRecords} سجل مرتبط</strong>). لا يمكن التراجع بعد
                          التأكيد.
                        </div>
                      </div>

                      <div className="patient-delete-impact-grid">
                        <div
                          className={`impact-item ${preview.patient.hasAccount ? 'is-always' : ''}`}
                        >
                          <span className="impact-label">حساب المريض والملف</span>
                          <strong className="impact-count">
                            {preview.patient.hasAccount ? 'سيُحذف نهائياً' : 'بدون حساب (ضيف)'}
                          </strong>
                        </div>
                        <div className={`impact-item ${s.appointmentsCount > 0 ? 'has-data' : ''}`}>
                          <span className="impact-label">جميع المواعيد</span>
                          <strong className="impact-count">{s.appointmentsCount} موعد</strong>
                        </div>
                        <div className={`impact-item ${s.subscriptionsCount > 0 ? 'has-data' : ''}`}>
                          <span className="impact-label">الاشتراكات</span>
                          <strong className="impact-count">{s.subscriptionsCount} اشتراك</strong>
                        </div>
                        <div className={`impact-item ${s.deviceCoursesCount > 0 ? 'has-data' : ''}`}>
                          <span className="impact-label">كورسات الأجهزة</span>
                          <strong className="impact-count">{s.deviceCoursesCount} كورس</strong>
                        </div>
                        <div className={`impact-item ${s.inbodyCount > 0 ? 'has-data' : ''}`}>
                          <span className="impact-label">قياسات InBody</span>
                          <strong className="impact-count">{s.inbodyCount} قياس</strong>
                        </div>
                        <div className={`impact-item ${s.prescriptionsCount > 0 ? 'has-data' : ''}`}>
                          <span className="impact-label">الروشتات والملاحظات</span>
                          <strong className="impact-count">
                            {s.prescriptionsCount + s.notesCount} سجل
                          </strong>
                        </div>
                      </div>
                    </>
                  );
                })()
              ) : null}
            </>
          ) : (
            <>
              <div className="delete-warning-banner">
                <AlertCircle size={18} style={{ flexShrink: 0 }} />
                <div>
                  <strong>تنبيه:</strong> سيتم حذف هذا الموعد فقط من قائمة المواعيد وجدول العيادة
                  وتحرير توقيته، مع الإبقاء على ملف الحالة وباقي السجلات إن وجدت.
                </div>
              </div>

              <div className="delete-summary-card">
                <div className="delete-summary-row">
                  <span>المريض:</span>
                  <strong>{a.name}</strong>
                </div>
                <div className="delete-summary-row">
                  <span>كود الحجز:</span>
                  <strong dir="ltr">#{a.reference}</strong>
                </div>
                <div className="delete-summary-row">
                  <span>الخدمة:</span>
                  <strong>{a.serviceTitle}</strong>
                </div>
                <div className="delete-summary-row">
                  <span>التاريخ والوقت:</span>
                  <strong>
                    {dateLabel(a.date)} · {a.isQueueOnly ? 'طابور مرن' : timeLabel(a.time)}
                  </strong>
                </div>
              </div>
            </>
          )}

          <Notice message={deleteError} error />

          <div className="modal-actions delete-modal-actions">
            <button
              type="button"
              className="btn-confirm-danger"
              disabled={
                deleteBusy ||
                (deleteMode === 'case' &&
                  (casePreviewQuery.isPending || Boolean(casePreviewQuery.error)))
              }
              onClick={() => void handleConfirmDelete()}
            >
              <Trash2 size={15} />
              <span>
                {deleteBusy
                  ? 'جاري الحذف...'
                  : deleteMode === 'case'
                    ? 'نعم، احذف الحالة بالكامل نهائياً'
                    : 'نعم، احذف هذا الموعد فقط'}
              </span>
            </button>
            <Button
              type="button"
              kind="light"
              disabled={deleteBusy}
              onClick={() => setDeleteMode(null)}
            >
              تراجع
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

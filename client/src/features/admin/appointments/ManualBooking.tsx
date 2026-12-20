import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PatientLastVisit, PatientVisitEligibility } from '@future/shared';
import {
  AlertCircle,
  Calendar,
  CalendarCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  HeartPulse,
  History,
  Phone,
  Stethoscope,
  User,
  UserCheck,
  UserPlus,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../../components/Auth';
import { DatePicker } from '../../../components/forms/DatePicker';
import { Loading } from '../../../components/ui';
import { useCatalog } from '../../../hooks/useCatalog';
import { addDays, dateLabel, formatPrice, timeLabel, today } from '../../../lib/api';
import { adminApi } from '../../../lib/portal-api';
import { Notice } from '../components/Notice';
import {
  StaffRecorderField,
  getInitialStaffName,
  saveStaffToHistory,
} from '../components/StaffRecorderField';
import { VisitPriceControl } from './VisitPriceControl';

export interface ManualBookingPatient {
  name: string;
  phone: string;
  userId?: string | null;
  fileNumber?: number;
  age?: number | null;
  lastVisit?: PatientLastVisit;
}

export interface ManualBookingDoneInfo {
  name: string;
  date: string;
  time?: string;
  queueOnly?: boolean;
  arrivedNow?: boolean;
}

interface ManualBookingProps {
  onDone: (info?: ManualBookingDoneInfo) => void;
  onCancel?: () => void;
  initialPatient?: ManualBookingPatient | null;
}

function formatInputPhone(raw: string): string {
  const trimmed = (raw || '').trim();
  if (/^\+201[0125]\d{7,8}$/.test(trimmed)) {
    return '0' + trimmed.slice(3);
  }
  return trimmed;
}

function isLookupReadyPhone(raw: string): boolean {
  const cleaned = raw.trim().replace(/[\s-]/g, '');
  if (cleaned.startsWith('+20')) return cleaned.length >= 13;
  if (cleaned.startsWith('0020')) return cleaned.length >= 14;
  if (cleaned.startsWith('01')) return cleaned.length >= 11;
  return cleaned.length >= 10;
}

function currentCairoTime(): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Cairo',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
  } catch {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}

export function ManualBooking({ onDone, onCancel, initialPatient }: ManualBookingProps) {
  const { user } = useAuth();
  const { data: catalog } = useCatalog();
  const services = catalog?.services || [];

  const [serviceId, setServiceId] = useState<string>('');
  const [date, setDate] = useState<string>(today());
  const [time, setTime] = useState<string>('');
  const [name, setName] = useState<string>(initialPatient?.name || '');
  const [phone, setPhone] = useState<string>(
    initialPatient ? formatInputPhone(initialPatient.phone) : '',
  );
  const [age, setAge] = useState<string>(initialPatient?.age ? String(initialPatient.age) : '');
  const [arrivedNow, setArrivedNow] = useState<boolean>(false);
  const [bypassDailyCapacity, setBypassDailyCapacity] = useState<boolean>(false);
  const [allowOverlap, setAllowOverlap] = useState<boolean>(false);
  const [longVisit, setLongVisit] = useState<boolean>(false);
  const [queueOnly, setQueueOnly] = useState<boolean>(false);
  const [historyExpanded, setHistoryExpanded] = useState<boolean>(false);
  const [useActiveSubscription, setUseActiveSubscription] = useState<boolean>(true);
  const [customPrice, setCustomPrice] = useState<string>('');
  const [recordedByName, setRecordedByName] = useState<string>(() =>
    getInitialStaffName(user?.name || ''),
  );
  const [consent, setConsent] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [debouncedPhone, setDebouncedPhone] = useState<string>(phone.trim());

  const isExistingPatient = Boolean(initialPatient);
  const queryClient = useQueryClient();
  const key = useRef({ payload: '', id: '' });
  const todayStr = useMemo(() => today(), []);
  const userManuallySelectedService = useRef(false);

  // Debounce phone input so typing never fires mid-entry requests or flickers layout
  useEffect(() => {
    const trimmed = phone.trim();
    if (!trimmed) {
      setDebouncedPhone('');
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedPhone(trimmed);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [phone]);

  // Reset history accordion & subscription toggle whenever patient selection changes
  useEffect(() => {
    setHistoryExpanded(false);
    setUseActiveSubscription(true);
  }, [debouncedPhone, initialPatient?.userId]);

  const phoneLookupEnabled = Boolean(isLookupReadyPhone(debouncedPhone) || initialPatient?.userId);

  // Check Patient Visit Eligibility (30-day consultation rule relative to selected date)
  const eligibilityQuery = useQuery<PatientVisitEligibility>({
    queryKey: ['admin', 'visit-eligibility', debouncedPhone, initialPatient?.userId, date],
    queryFn: () =>
      adminApi.checkVisitEligibility({
        phone: debouncedPhone,
        userId: initialPatient?.userId || undefined,
        date,
      }),
    enabled: phoneLookupEnabled,
    placeholderData: phoneLookupEnabled ? keepPreviousData : undefined,
    staleTime: 0,
  });
  const eligibility = eligibilityQuery.data;
  const activeSubscription = eligibility?.activeSubscription || null;
  const isCoveredByActiveSubscription = Boolean(activeSubscription && useActiveSubscription);

  // Auto-suggest service and guarantee followup is never left selected when ineligible
  useEffect(() => {
    if (!eligibility) return;
    if (!eligibility.isConsultationValid && !activeSubscription && serviceId === 'followup') {
      setServiceId(eligibility.suggestedServiceId || 'nutrition');
      return;
    }
    if (eligibility.suggestedServiceId && !userManuallySelectedService.current) {
      setServiceId(eligibility.suggestedServiceId);
      if (
        eligibility.suggestedServiceId === 'followup' &&
        eligibility.isUpcomingPrimary &&
        eligibility.lastDate &&
        date < eligibility.lastDate
      ) {
        setDate(eligibility.lastDate);
        setTime('');
      }
    }
  }, [
    eligibility?.suggestedServiceId,
    eligibility?.isConsultationValid,
    eligibility?.isUpcomingPrimary,
    eligibility?.lastDate,
    serviceId,
  ]);

  // Default to first service when catalog loads (only if no suggested service)
  useEffect(() => {
    if (!serviceId && services.length > 0 && !eligibility?.suggestedServiceId) {
      setServiceId(services[0].id);
    }
  }, [services, serviceId, eligibility?.suggestedServiceId]);

  // Query flexible admin slots for chosen service & date
  const availabilityQuery = useQuery({
    queryKey: ['admin', 'manual-slots', serviceId, date],
    queryFn: () => adminApi.manualAvailability(serviceId, date),
    enabled: Boolean(serviceId && date),
  });

  const allSlots = useMemo(
    () => availabilityQuery.data?.slots.filter((s) => s.reason !== 'blocked') || [],
    [availabilityQuery.data],
  );
  const extraTurnSlot = useMemo(
    () => allSlots.find((s) => s.isExtraTurn && s.available),
    [allSlots],
  );
  const dailyCapacity = availabilityQuery.data?.dailyCapacity;
  const planningInfo = availabilityQuery.data?.planning;

  const turnMode = availabilityQuery.data?.mode === 'turns';
  // In turn mode a typed time (e.g. a walk-in at 3:07) belongs to the turn that contains it.
  const selectedSlotMeta = useMemo(() => {
    const list = availabilityQuery.data?.slots || [];
    const exact = list.find((s) => s.time === time);
    if (exact || !turnMode || !time) return exact;
    return list.find((s) => s.endTime && s.time <= time && time < s.endTime);
  }, [availabilityQuery.data, time, turnMode]);
  const hasTimeConflict = Boolean(
    !queueOnly &&
      time &&
      selectedSlotMeta &&
      !selectedSlotMeta.isExtraTurn &&
      (selectedSlotMeta.reason === 'booked' || selectedSlotMeta.reason === 'blocked'),
  );

  useEffect(() => {
    setAllowOverlap(false);
  }, [date, serviceId]);

  useEffect(() => {
    setBypassDailyCapacity(Boolean(dailyCapacity?.isFull));
  }, [dailyCapacity?.isFull, date]);

  useEffect(() => {
    if (!dailyCapacity?.isFull || !extraTurnSlot) return;
    if (time || queueOnly) return;
    setQueueOnly(true);
    setTime(extraTurnSlot.time);
  }, [dailyCapacity?.isFull, extraTurnSlot, time, queueOnly]);

  const selectedService = useMemo(
    () => services.find((s) => s.id === serviceId) || services[0],
    [services, serviceId],
  );

  const getEffectiveSessionCatalogPrice = (svc?: typeof selectedService) => {
    if (!svc || svc.price === null || svc.price === undefined) return null;
    if (svc.id === 'monthly') {
      const sessionsCount = Math.max(1, Number(svc.sessions) || 4);
      return Math.round((svc.price / sessionsCount) * 100) / 100;
    }
    return svc.price;
  };

  const activeSubSessionPrice = activeSubscription
    ? activeSubscription.paymentMode === 'per_session'
      ? (activeSubscription.perSessionPrice ?? 70)
      : 0
    : 0;

  // Sync default booking price whenever the selected service or active subscription toggle changes
  useEffect(() => {
    if (isCoveredByActiveSubscription && activeSubscription) {
      setCustomPrice(String(activeSubSessionPrice));
      return;
    }
    if (!selectedService) return;
    const defaultPrice = getEffectiveSessionCatalogPrice(selectedService);
    setCustomPrice(defaultPrice !== null && defaultPrice !== undefined ? String(defaultPrice) : '');
  }, [
    selectedService?.id,
    selectedService?.price,
    selectedService?.sessions,
    isCoveredByActiveSubscription,
    activeSubscription?.id,
    activeSubSessionPrice,
  ]);

  // Quick Days
  const quickDays = useMemo(
    () => [
      { label: 'اليوم', val: todayStr },
      { label: 'غداً', val: addDays(todayStr, 1) },
      { label: 'بعد غد', val: addDays(todayStr, 2) },
    ],
    [todayStr],
  );

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!name.trim()) {
      setError('يرجى كتابة اسم المريض بالكامل');
      return;
    }
    if (!phone.trim()) {
      setError('يرجى كتابة رقم الهاتف للتواصل والواتساب');
      return;
    }
    if (!time && !queueOnly) {
      setError('يرجى اختيار وقت أو تفعيل الإضافة على طابور اليوم');
      return;
    }
    if (
      serviceId === 'followup' &&
      eligibility &&
      !eligibility.isConsultationValid &&
      !isCoveredByActiveSubscription
    ) {
      setError(
        'لا يمكن حجز «إعادة كشف» بعد مرور أكثر من 30 يوماً على آخر موعد. يرجى اختيار «كشف واستشارة بالعيادة».',
      );
      return;
    }
    if (hasTimeConflict && !allowOverlap) {
      setError(
        'التوقيت المختار يتعارض مع حجز قائم أو فترة غير متاحة. اختر موعداً متاحاً أو فعّل خيار «تجاوز التعارض يدوياً» أسفل الأوقات.',
      );
      return;
    }
    if (recordedByName.trim().length < 2) {
      setError('يرجى تحديد أو كتابة اسم السكرتيرة أو المسؤول عن تسجيل الموعد.');
      return;
    }

    setBusy(true);
    setError('');

    const effectiveTime = time || extraTurnSlot?.time || '21:00';
    const body = {
      serviceId,
      date,
      time: effectiveTime,
      name: name.trim(),
      phone: phone.trim(),
      consent: true,
      ...(queueOnly ? { queueOnly: true, bypassDailyCapacity: true } : {}),
      ...(!queueOnly && allowOverlap ? { allowOverlap: true } : {}),
      ...(!queueOnly && turnMode && longVisit ? { longVisit: true } : {}),
      ...(age.trim() && !isNaN(Number(age)) ? { age: Number(age) } : {}),
      ...(date === todayStr && arrivedNow ? { arrivedNow: true } : {}),
      ...(bypassDailyCapacity || queueOnly || dailyCapacity?.isFull
        ? { bypassDailyCapacity: true }
        : {}),
      ...(initialPatient?.userId ? { userId: initialPatient.userId } : {}),
      ...(isCoveredByActiveSubscription && activeSubscription
        ? {
            subscriptionId: activeSubscription.id,
            ...(activeSubscription.paymentMode === 'per_session' &&
            customPrice.trim() !== '' &&
            !isNaN(Number(customPrice))
              ? { price: Math.max(0, Math.round(Number(customPrice))) }
              : {}),
          }
        : customPrice.trim() !== '' && !isNaN(Number(customPrice))
          ? { price: Math.max(0, Math.round(Number(customPrice))) }
          : {}),
      recordedByName: recordedByName.trim(),
    };

    const payload = JSON.stringify(body);
    if (key.current.payload !== payload) {
      key.current = { payload, id: crypto.randomUUID() };
    }

    try {
      await adminApi.manual(body, key.current.id);
      saveStaffToHistory(recordedByName.trim());
      void queryClient.invalidateQueries({ queryKey: ['admin', 'visit-eligibility'] });
      onDone({
        name: name.trim(),
        date,
        time: queueOnly ? undefined : effectiveTime,
        queueOnly,
        arrivedNow: date === todayStr && arrivedNow,
      });
    } catch (err) {
      setError((err as Error).message || 'حدث خطأ أثناء إضافة الموعد');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="manual-booking-form" onSubmit={(e) => void handleSubmit(e)}>
      {/* 1. Clinical Info Banner */}
      <div className="mb-info-banner">
        <span className="mb-info-icon-box" aria-hidden="true">
          <Clock size={14} />
        </span>
        <span>
          {isExistingPatient ? (
            <>
              حجز موعد جديد سريع للمريض <strong>{initialPatient?.name}</strong>
              {initialPatient?.fileNumber ? ` (ملف #${initialPatient.fileNumber})` : ''}؛ اختر نوع
              الخدمة (كشف جديد أو إعادة أو متابعة) واليوم والتوقيت، وسيُدرج الحجز تلقائياً بحالة{' '}
              <strong>«مؤكد»</strong> في جدول المواعيد.
            </>
          ) : (
            <>
              تسجيل موعد كشف أو متابعة يدوي للحالات الواردة هاتفياً أو الحاضرة بالمركز؛ يُدرج الحجز
              تلقائياً بحالة <strong>«مؤكد»</strong> في جدول المواعيد وسعة اليوم مع ربطه بسجلات
              المريض.
            </>
          )}
        </span>
      </div>

      {/* 2. Patient Basic Information */}
      <div className="mb-section">
        <div className="mb-section-header-row">
          <h3 className="mb-section-title">
            <span className="mb-section-icon" aria-hidden="true">
              <User size={15} />
            </span>
            بيانات المريض الأساسية
          </h3>
          {isExistingPatient && (
            <div className="mb-existing-patient-badges">
              {initialPatient?.fileNumber ? (
                <span className="file-tag-pill" dir="rtl">
                  ملف #{initialPatient.fileNumber}
                </span>
              ) : null}
              <span className={`user-type-tag ${initialPatient?.userId ? 'is-user' : 'is-guest'}`}>
                {initialPatient?.userId ? 'حساب مسجل' : 'بيانات محفوظة'}
              </span>
            </div>
          )}
        </div>
        <div className="mb-inputs-grid">
          <label className="mb-field-label">
            <span>الاسم ثلاثي / بالكامل *</span>
            <div className="mb-input-wrap">
              <User size={16} className="mb-input-icon " />
              <input
                type="text"
                required
                minLength={3}
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={busy}
                autoFocus={!isExistingPatient}
              />
            </div>
            <span className="mb-field-helper">الاسم كما سيظهر في ملف المريض والروشتة الطبية.</span>
          </label>

          <label className="mb-field-label">
            <span>رقم الهاتف (واتساب) *</span>
            <div className="mb-input-wrap">
              <Phone size={16} className="mb-input-icon" />
              <input
                type="tel"
                required
                dir="ltr"
                placeholder="010xxxxxxxx"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                disabled={busy}
              />
            </div>
            <span className="mb-field-helper">يُستخدم للتواصل وإرسال تذكيرات الموعد والروشتة.</span>
          </label>

          <label className="mb-field-label">
            <span>السن / العمر (اختياري)</span>
            <div className="mb-input-wrap">
              <input
                type="number"
                min={1}
                max={120}
                placeholder="مثال: 28 سنة"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                disabled={busy}
              />
            </div>
            <span className="mb-field-helper">
              لتحديد الاحتياج الغذائي وحسابات معدل الحرق وجلسات التفتيت.
            </span>
          </label>
        </div>
      </div>

      {/* 3. Service Selector Cards */}
      <div className="mb-section">
        <h3 className="mb-section-title">
          <span className="mb-section-icon" aria-hidden="true">
            <Stethoscope size={15} />
          </span>
          اختيار الخدمة الطبية
        </h3>

        {eligibility && (
          <div
            className={`consultation-eligibility-banner is-${
              eligibility.isConsultationValid
                ? 'valid'
                : eligibility.hasPreviousVisit
                  ? 'expired'
                  : 'new'
            }`}
          >
            <div className="ceb-icon-wrap">
              {eligibility.isConsultationValid ? (
                <CheckCircle2 size={20} />
              ) : eligibility.hasPreviousVisit ? (
                <AlertCircle size={20} />
              ) : eligibility.isRegisteredPatient ? (
                <UserCheck size={20} />
              ) : (
                <UserPlus size={20} />
              )}
            </div>
            <div className="ceb-content">
              <div className="ceb-header">
                <strong className="ceb-title">
                  {eligibility.hasPreviousVisit
                    ? eligibility.isUpcomingPrimary
                      ? 'موعد كشف قادم للمريض (تبدأ مهلة الـ 30 يوماً من تاريخه)'
                      : eligibility.isConsultationValid
                        ? 'استشارة سارية للمريض (أقل من شهر)'
                        : 'تنبيه إداري: انتهت فترة صلاحية الاستشارة (أكثر من 30 يوماً)'
                    : eligibility.isRegisteredPatient
                      ? 'مريض مسجل بالعيادة'
                      : 'حجز مريض جديد لأول مرة بالعيادة'}
                </strong>
                <span className="ceb-date-chip">
                  <Clock size={11} />
                  {eligibility.humanLabel}
                </span>
              </div>
              <p className="ceb-notice">{eligibility.notice}</p>
              {!eligibility.isConsultationValid && eligibility.hasPreviousVisit && (
                <div className="ceb-action-note">
                  تم قفل خيار «إعادة الكشف» وتوجيه الحجز تلقائياً إلى{' '}
                  <strong>«كشف واستشارة بالعيادة (200 ج.م)»</strong> لتخطي مهلة الـ 30 يوماً وفقاً
                  لسياسة العيادة.
                </div>
              )}
              {eligibility.isConsultationValid && (
                <div className="ceb-action-note">
                  {!eligibility.hasPreviousVisit
                    ? 'خيار «إعادة كشف واستشارة متابعة (70 ج.م)» مفتوح لعدم وجود زيارة سابقة مسجلة بالنظام — وبمجرد تسجيل موعد تبدأ مهلة الـ 30 يوماً وتُغلق الإعادة تلقائياً بعد انتهائها.'
                    : eligibility.isUpcomingPrimary
                      ? `موعد الكشف الأساسي محجوز بتاريخ ${eligibility.lastDate} — يمكن حجز «إعادة كشف واستشارة متابعة» ابتداءً من ذلك التاريخ ولمدة 30 يوماً.`
                      : `مؤهل لحجز «إعادة كشف واستشارة متابعة (70 ج.م)» (متبقي ${eligibility.daysRemaining} يوم في صلاحية الاستشارة).`}
                </div>
              )}
              {eligibility.history && eligibility.history.length > 0 && (
                <div className={`mb-patient-history-dossier ${historyExpanded ? 'is-open' : ''}`}>
                  <button
                    type="button"
                    className="mb-phd-toggle-btn"
                    aria-expanded={historyExpanded}
                    onClick={() => setHistoryExpanded((prev) => !prev)}
                  >
                    <span className="mb-phd-toggle-right">
                      <History size={14} color="#1b4332" />
                      <strong className="mb-phd-title">
                        سجل الزيارات السابقة للمريض بالمركز ({eligibility.history.length})
                      </strong>
                    </span>
                    <span className="mb-phd-toggle-left">
                      <span>{historyExpanded ? 'إخفاء السجل' : 'عرض السجل'}</span>
                      <ChevronDown
                        size={15}
                        className={`mb-phd-chevron ${historyExpanded ? 'is-rotated' : ''}`}
                      />
                    </span>
                  </button>
                  {historyExpanded && (
                    <div className="mb-phd-body">
                      <span className="mb-phd-hint">مرتبة من الأحدث للأقدم</span>
                      <div className="mb-phd-cards">
                        {eligibility.history.map((h, i) => (
                          <div key={h.reference || i} className="mb-phd-card">
                            <div className="mb-phd-card-top">
                              <span className="mb-phd-service-title">{h.serviceTitle}</span>
                              <span className="mb-phd-rel-chip">{h.humanRelative}</span>
                            </div>
                            <div className="mb-phd-card-bottom">
                              <span className="mb-phd-date">
                                <CalendarDays size={11} />
                                <span>
                                  {dateLabel(h.date, {
                                    weekday: 'short',
                                    day: 'numeric',
                                    month: 'short',
                                    year: 'numeric',
                                  })}
                                </span>
                              </span>
                              <span className="mb-phd-time">
                                <Clock size={11} />
                                <span dir="ltr">{timeLabel(h.time)}</span>
                              </span>
                              {h.price !== null && h.price !== undefined && (
                                <span className="mb-phd-price">{h.price} ج.م مسددة</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Active Monthly / Package Subscription Auto-Linking Banner */}
        {activeSubscription && (
          <div className="mb-subscription-banner">
            <div className="mb-sub-banner-top">
              <div className="mb-sub-banner-title-wrap">
                <CheckCircle2 size={18} color="#065f46" style={{ flexShrink: 0 }} />
                <div>
                  <strong>اشتراك نشط: {activeSubscription.programTitle}</strong>
                  <div className="mb-sub-banner-meta">
                    <span>
                      متبقي <strong>{activeSubscription.remainingSessions}</strong> من{' '}
                      {activeSubscription.sessionsTotal} جلسات
                    </span>
                    {activeSubscription.endDate && (
                      <span>
                        {' '}
                        · ساري حتى{' '}
                        {dateLabel(activeSubscription.endDate, {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <span className="mb-sub-count-pill">
                {activeSubscription.sessionsUsed}/{activeSubscription.sessionsTotal} مستخدمة
              </span>
            </div>

            <label className="mb-sub-toggle-label">
              <input
                type="checkbox"
                checked={useActiveSubscription}
                onChange={(e) => setUseActiveSubscription(e.target.checked)}
              />
              <span>
                {activeSubSessionPrice > 0
                  ? `احتساب هذه الزيارة ضمن الاشتراك النشط (رسوم الجلسة: ${formatPrice(activeSubSessionPrice)} ج.م — وتُخصم جلسة تلقائياً عند إتمام الكشف)`
                  : 'احتساب هذه الزيارة ضمن الاشتراك النشط (0 ج.م إضافي — وتُخصم جلسة تلقائياً عند إتمام الكشف)'}
              </span>
            </label>
          </div>
        )}

        {!isCoveredByActiveSubscription && serviceId === 'monthly' && (
          <div className="mb-monthly-auto-note">
            💡 بمجرد حفظ هذا الموعد، سيتم إدراج باقة «برنامج متابعة شهرية (4 جلسات · 280 ج.م — 70
            ج.م/جلسة)» تلقائياً في تبويب الاشتراكات (بانتظار التفعيل)، وتتفعّل وتُحسب الجلسة الأولى
            (1 من 4) مع تحصيل 70 ج.م عند حضور كل جلسة.
          </div>
        )}

        {/* In-Clinic Visit Badge (Online consultations removed — all bookings are clinic visits) */}
        <div
          style={{
            margin: '0.6rem 0',
            padding: '0.45rem 0.75rem',
            borderRadius: '8px',
            background: '#f0fdf4',
            border: '1px solid #bbf7d0',
            color: '#065f46',
            fontSize: '0.82rem',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <span>🏥 نوع الحضور: زيارة فعلية بمقر العيادة (جدول موحد مع حجوزات الموقع)</span>
          {planningInfo && (
            <span style={{ color: '#047857', fontSize: '0.78rem' }}>
              الوقت التخطيطي بالجدول: {planningInfo.totalBlockedMinutes} د
              {planningInfo.safetyBufferMinutes > 0
                ? ` (${planningInfo.plannedDurationMinutes} + ${planningInfo.safetyBufferMinutes} هامش أمان)`
                : ''}
              {planningInfo.isInitialDefault ? ' · قيمة ابتدائية' : ''}
            </span>
          )}
        </div>

        {isCoveredByActiveSubscription && activeSubscription ? (
          <div className="mb-services-grid" role="radiogroup" aria-label="الخدمة الطبية">
            <div
              role="radio"
              aria-checked="true"
              className="mb-service-card is-selected"
              style={{ gridColumn: '1 / -1' }}
            >
              <div className="mb-service-top">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CalendarCheck size={18} color="#194f2c" />
                  <h4 className="mb-service-title">
                    تكملة باقة المتابعة الشهرية — جلسة رقم{' '}
                    {Math.min(
                      activeSubscription.sessionsUsed + 1,
                      activeSubscription.sessionsTotal,
                    )}{' '}
                    من {activeSubscription.sessionsTotal}
                  </h4>
                </div>
                <div className="mb-service-radio">
                  <Check size={12} strokeWidth={3} />
                </div>
              </div>
              <div className="mb-service-tags">
                <span className="mb-service-pill is-price">
                  {activeSubSessionPrice > 0
                    ? `${formatPrice(activeSubSessionPrice)} ج.م (ضمن الاشتراك)`
                    : '0 ج.م (ضمن الاشتراك)'}
                </span>
                <span className="mb-service-pill">
                  <Clock size={11} /> {selectedService?.duration || 30} دقيقة
                </span>
                <span className="mb-service-pill">
                  متبقي {activeSubscription.remainingSessions} من {activeSubscription.sessionsTotal}{' '}
                  جلسات
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="mb-services-grid" role="radiogroup" aria-label="الخدمة الطبية">
          {services.map((s) => {
            const isSelected = s.id === serviceId;
            const isSpecialty = s.id === 'women';
            const Icon =
              s.id === 'monthly' ? CalendarCheck : isSpecialty ? HeartPulse : Stethoscope;
            const isFollowupBlocked =
              s.id === 'followup' &&
              Boolean(
                eligibility && !eligibility.isConsultationValid && !isCoveredByActiveSubscription,
              );
            const isFollowupExpired = isFollowupBlocked && Boolean(eligibility?.hasPreviousVisit);

            return (
              <div
                key={s.id}
                role="radio"
                tabIndex={isFollowupBlocked ? -1 : 0}
                aria-checked={isSelected}
                aria-disabled={isFollowupBlocked}
                className={`mb-service-card ${isSelected ? 'is-selected' : ''} ${
                  isFollowupBlocked ? 'is-disabled' : ''
                }`}
                style={{ position: 'relative' }}
                onClick={() => {
                  if (isFollowupBlocked) return;
                  userManuallySelectedService.current = true;
                  if (serviceId !== s.id) {
                    setServiceId(s.id);
                    setTime('');
                  }
                }}
                onKeyDown={(e) => {
                  if (isFollowupBlocked) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    userManuallySelectedService.current = true;
                    if (serviceId !== s.id) {
                      setServiceId(s.id);
                      setTime('');
                    }
                  }
                }}
              >
                {isFollowupBlocked && (
                  <span
                    className="service-expired-warning-chip"
                    title={
                      isFollowupExpired
                        ? 'مغلق: تجاوز المريض مهلة الـ 30 يوماً من آخر موعد مسجل'
                        : 'مغلق: يلزم تسجيل كشف أولاً قبل حجز الإعادة'
                    }
                  >
                    {isFollowupExpired ? 'مغلق · تخطى 30 يوماً' : 'مغلق · يلزم كشف أولاً'}
                  </span>
                )}
                <div className="mb-service-top">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Icon size={18} color={isSelected ? '#194f2c' : '#4b6b55'} />
                    <h4 className="mb-service-title">{s.title}</h4>
                  </div>
                  <div className="mb-service-radio">
                    {isSelected && <Check size={12} strokeWidth={3} />}
                  </div>
                </div>

                <div className="mb-service-tags">
                  <span className="mb-service-pill is-price">{s.price} ج.م</span>
                  <span className="mb-service-pill">
                    <Clock size={11} /> {s.duration} دقيقة
                  </span>
                  {s.sessions && s.sessions > 1 ? (
                    <span className="mb-service-pill">{s.sessions} متابعات</span>
                  ) : null}
                </div>
              </div>
            );
          })}
          </div>
        )}

        {!isCoveredByActiveSubscription && selectedService && (
          <div style={{ marginTop: '12px' }}>
            <VisitPriceControl
              value={customPrice}
              onChange={setCustomPrice}
              catalogPrice={getEffectiveSessionCatalogPrice(selectedService)}
              label={
                selectedService.id === 'monthly'
                  ? 'رسوم هذه الجلسة من الاشتراك / الخصم (ج.م)'
                  : 'رسوم الزيارة / الخصم (ج.م)'
              }
              helper={
                selectedService.id === 'monthly'
                  ? 'يدفع المريض 70 ج.م مع كل جلسة من الـ 4 جلسات (إجمالي 280 ج.م)، ويمكنك تعديل رسوم هذه الجلسة أو تطبيق خصم.'
                  : 'يمكنك اعتماد السعر الرسمي، أو تطبيق خصم 50%، أو اختيار بالمجان (0 ج.م)، أو كتابة أي مبلغ مخفّض.'
              }
              disabled={busy}
            />
          </div>
        )}
        {isCoveredByActiveSubscription && activeSubscription?.paymentMode === 'per_session' && (
          <div style={{ marginTop: '12px' }}>
            <VisitPriceControl
              value={customPrice}
              onChange={setCustomPrice}
              catalogPrice={activeSubSessionPrice}
              label="رسوم جلسة الاشتراك (ج.م)"
              helper="يمكنك اعتماد رسوم الجلسة ضمن الاشتراك أو تعديلها أو عمل خصم لهذه الجلسة."
              disabled={busy}
            />
          </div>
        )}
      </div>

      {/* 4. Date & Time Selection */}
      <div className="mb-section">
        <h3 className="mb-section-title">
          <span className="mb-section-icon" aria-hidden="true">
            <Calendar size={15} />
          </span>
          تاريخ وتوقيت الحجز
        </h3>

        {/* Quick Date Chips */}
        <div className="mb-quick-dates-row">
          <span style={{ fontSize: '12px', color: '#55725d', fontWeight: 700 }}>أيام سريعة:</span>
          {quickDays.map((qd) => (
            <button
              type="button"
              key={qd.val}
              className={`mb-quick-date-btn ${date === qd.val ? 'is-active' : ''}`}
              onClick={() => {
                setDate(qd.val);
                setTime('');
                setQueueOnly(false);
              }}
            >
              <span>{qd.label}</span>
              <span style={{ opacity: 0.8, fontSize: '11px' }}>
                ({dateLabel(qd.val, { weekday: 'short', day: 'numeric', month: 'short' })})
              </span>
            </button>
          ))}
        </div>

        {/* DatePicker */}
        <div className="mb-datepicker-box">
          <DatePicker
            value={date}
            minDate={todayStr}
            maxDate={addDays(todayStr, 90)}
            onChange={(newDate) => {
              if (newDate) {
                setDate(newDate);
                setTime('');
                setQueueOnly(false);
              }
            }}
          />
        </div>

        {/* Slots Grid + Flexible Walk-In Now Action */}
        <div className="mb-slots-box">
          <div className="mb-slots-header">
            <span>
              {turnMode ? 'أدوار يوم' : 'الفترات المتاحة ليوم'}{' '}
              {dateLabel(date, { weekday: 'long', day: 'numeric', month: 'long' })}
              {turnMode && availabilityQuery.data?.turnPaceMinutes
                ? ` · دور كل ${Math.round(availabilityQuery.data.turnPaceMinutes)} دقيقة`
                : ''}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {dailyCapacity && (
                <span
                  style={{
                    fontSize: '12px',
                    color: dailyCapacity.isFull ? '#065f46' : '#1b532f',
                    fontWeight: 700,
                  }}
                >
                  {dailyCapacity.bookedCount} / {dailyCapacity.limit} حالة
                  {turnMode && availabilityQuery.data?.nextTurnNumber
                    ? ` · الدور التالي #${availabilityQuery.data.nextTurnNumber}`
                    : ''}
                </span>
              )}
              <button
                type="button"
                className={`mb-now-chip ${queueOnly ? 'is-active' : ''}`}
                onClick={() => {
                  const next = !queueOnly;
                  setQueueOnly(next);
                  if (next) {
                    setBypassDailyCapacity(true);
                    if (!time) setTime(extraTurnSlot?.time || '21:00');
                  }
                }}
                title="إضافة المريض على طابور اليوم دون التقيد بساعة محددة"
              >
                <Zap size={12} />
                <span>طابور مرن (بدون ساعة)</span>
              </button>
              {date === todayStr && (
                <button
                  type="button"
                  className={`mb-now-chip ${!queueOnly && arrivedNow && time ? 'is-active' : ''}`}
                  onClick={() => {
                    setQueueOnly(false);
                    setTime(currentCairoTime());
                    setArrivedNow(true);
                  }}
                >
                  <Zap size={12} />
                  <span>تسجيل حضور الآن ({timeLabel(currentCairoTime())})</span>
                </button>
              )}
            </div>
          </div>

          {dailyCapacity?.isFull && (
            <div className="mb-capacity-bypass-banner is-active" role="status">
              <span>
                اكتمل حد الموقع للجمهور ({dailyCapacity.limit} حالة). الإضافة اليدوية مفتوحة بدون
                قيود — يمكنك تسجيل الحالة التالية (#
                {extraTurnSlot?.turnNumber || dailyCapacity.bookedCount + 1}) على طابور اليوم أو
                اختيار أي وقت مخصص يدوياً.
              </span>
            </div>
          )}

          {availabilityQuery.isPending ? (
            <Loading label="جاري جلب الفترات..." />
          ) : (
            <>
              <div className="mb-slots-grid">
                {allSlots.map((s) => {
                  const isExtra = Boolean(s.isExtraTurn);
                  const isChosen = isExtra ? queueOnly : !queueOnly && time === s.time;
                  const count = s.bookedCount || 0;
                  const cap = s.capacity || 1;
                  const isBooked = !isExtra && s.reason === 'booked';
                  const isPast = !isExtra && s.reason === 'past';
                  return (
                    <button
                      type="button"
                      key={`${s.turnNumber || 'slot'}-${isExtra ? 'extra' : s.time}`}
                      className={`mb-slot-btn ${isChosen ? 'is-selected' : ''} ${isExtra ? 'is-extra-turn' : ''} ${isBooked ? 'is-booked-online' : ''} ${isPast ? 'is-past-slot' : ''}`}
                      onClick={() => {
                        if (isExtra) {
                          setQueueOnly(true);
                          setBypassDailyCapacity(true);
                          setTime(s.time);
                        } else {
                          setQueueOnly(false);
                          setTime(s.time);
                          if (isBooked) {
                            setAllowOverlap(false);
                          }
                        }
                      }}
                      aria-pressed={isChosen}
                      title={
                        isExtra
                          ? `إضافة دور #${s.turnNumber || ''} على طابور اليوم بدون تقيد بساعة محددة`
                          : isBooked
                            ? `محجوز بالفعل (${count}/${cap}) — لا يُحجز إلا بتأكيد تجاوز التعارض يدوياً`
                            : isPast
                              ? 'فات وقت هذا الموعد (متاح للتسجيل الإداري)'
                              : count > 0
                                ? `متاح للحجز (${count}/${cap})`
                                : 'متاح'
                      }
                    >
                      <Clock size={12} />
                      <span>
                        {isExtra
                          ? `دور #${s.turnNumber || availabilityQuery.data?.nextTurnNumber || (dailyCapacity?.bookedCount || 0) + 1}`
                          : timeLabel(s.time)}
                      </span>
                      {isExtra ? (
                        <span className={`mb-slot-tag is-extra ${isChosen ? 'is-selected' : ''}`}>
                          + طابور مرن (بدون ساعة)
                        </span>
                      ) : isBooked ? (
                        <span className={`mb-slot-tag is-booked ${isChosen ? 'is-selected' : ''}`}>
                          محجوز ({count})
                        </span>
                      ) : isPast ? (
                        <span className={`mb-slot-tag is-past ${isChosen ? 'is-selected' : ''}`}>
                          فات
                        </span>
                      ) : count > 0 ? (
                        <span className={`mb-slot-count ${isChosen ? 'is-selected' : ''}`}>
                          ({count}/{cap})
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              {hasTimeConflict && (
                <div
                  style={{
                    marginTop: '0.75rem',
                    padding: '0.75rem 0.9rem',
                    borderRadius: '10px',
                    background: '#fef2f2',
                    border: '1.5px solid #fecaca',
                    color: '#991b1b',
                    fontSize: '0.84rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.45rem',
                  }}
                >
                  <strong>
                    ⚠️ تحذير تعارض موعد: التوقيت ({timeLabel(time)}) محجوز مسبقاً أو غير متاح ضمن
                    الجدول الموحد.
                  </strong>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      cursor: 'pointer',
                      fontWeight: 700,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={allowOverlap}
                      onChange={(e) => setAllowOverlap(e.target.checked)}
                    />
                    <span>
                      أؤكد تجاوز التعارض يدوياً وتسجيل هذا الموعد كحالة إضافية استثنائية في نفس
                      التوقيت
                    </span>
                  </label>
                </div>
              )}

              <div className="mb-custom-time-row">
                <label className="mb-custom-time-label">
                  <span>أو تحديد وقت مخصص يدوياً:</span>
                  <input
                    type="time"
                    value={queueOnly ? '' : time}
                    onChange={(e) => {
                      setQueueOnly(false);
                      setTime(e.target.value);
                    }}
                    className="mb-custom-time-input"
                    dir="ltr"
                  />
                </label>
                <label
                  className="mb-arrived-toggle"
                  style={{ borderColor: '#fde68a', background: '#fffbeb', color: '#92400e' }}
                >
                  <input
                    type="checkbox"
                    checked={allowOverlap}
                    onChange={(e) => setAllowOverlap(e.target.checked)}
                  />
                  <span>تجاوز تعارض الوقت يدوياً (عند الحاجة)</span>
                </label>
                {turnMode && (
                  <label className="mb-arrived-toggle">
                    <input
                      type="checkbox"
                      checked={longVisit}
                      onChange={(e) => setLongVisit(e.target.checked)}
                    />
                    <span>كشف مطوّل (يحجز الدور ده والدور اللي بعده)</span>
                  </label>
                )}
                {date === todayStr && (
                  <label className="mb-arrived-toggle">
                    <input
                      type="checkbox"
                      checked={arrivedNow}
                      onChange={(e) => setArrivedNow(e.target.checked)}
                    />
                    <span>المريض موجود بالعيادة الآن (يدخل صالة الانتظار فوراً)</span>
                  </label>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* 5. Staff Recorder Attribution */}
      <div className="mb-section">
        <h3 className="mb-section-title">
          <span className="mb-section-icon" aria-hidden="true">
            <UserCheck size={15} />
          </span>
          سُجّل بواسطة مين؟ (المسؤول عن تسجيل الحجز)
        </h3>
        <div className="mb-staff-card">
          <StaffRecorderField
            value={recordedByName}
            onChange={setRecordedByName}
            label="اختاري اسم السكرتيرة أو المسؤول:"
          />
        </div>
      </div>

      {/* 6. Summary Strip */}
      {selectedService && (
        <div className="mb-summary-strip">
          <CheckCircle2 size={18} color="#174d2b" style={{ flexShrink: 0 }} />
          <div>
            <span>
              <strong>الخدمة:</strong>{' '}
              {isCoveredByActiveSubscription && activeSubscription
                ? `تكملة باقة المتابعة الشهرية · جلسة ${Math.min(activeSubscription.sessionsUsed + 1, activeSubscription.sessionsTotal)} من ${activeSubscription.sessionsTotal} (0 ج.م · ضمن الاشتراك)`
                : (() => {
                    const effectivePrice =
                      customPrice.trim() !== '' && !isNaN(Number(customPrice))
                        ? Math.max(0, Math.round(Number(customPrice)))
                        : selectedService.price;
                    if (effectivePrice === 0) {
                      return `${selectedService.title} (بالمجان · 0 ج.م)`;
                    }
                    if (
                      typeof selectedService.price === 'number' &&
                      effectivePrice !== null &&
                      effectivePrice < selectedService.price
                    ) {
                      return `${selectedService.title} (${effectivePrice} ج.م بعد الخصم بدل ${selectedService.price} ج.م)`;
                    }
                    return `${selectedService.title} (${effectivePrice ?? selectedService.price} ج.م)`;
                  })()}
            </span>
            <span className="mb-summary-bullet"> • </span>
            <span>
              <strong>الميعاد:</strong>{' '}
              {dateLabel(date, { weekday: 'short', day: 'numeric', month: 'short' })}
            </span>
            {queueOnly ? (
              <>
                <span className="mb-summary-bullet"> • </span>
                <span>
                  <strong>الترتيب:</strong>{' '}
                  {availabilityQuery.data?.nextTurnNumber || extraTurnSlot?.turnNumber
                    ? `دور #${availabilityQuery.data?.nextTurnNumber || extraTurnSlot?.turnNumber} · طابور مرن (بدون ساعة محددة)`
                    : 'طابور اليوم (بدون ساعة محددة)'}
                </span>
              </>
            ) : time ? (
              <>
                <span className="mb-summary-bullet"> • </span>
                <span>
                  <strong>الساعة:</strong> {timeLabel(time)}
                  {turnMode &&
                  availabilityQuery.data?.nextTurnNumber &&
                  (!hasTimeConflict || allowOverlap)
                    ? ` (دور #${availabilityQuery.data.nextTurnNumber})`
                    : ''}
                </span>
              </>
            ) : (
              <span style={{ color: '#b45309', fontWeight: 600 }}> (يرجى اختيار التوقيت)</span>
            )}
            {recordedByName.trim() && (
              <>
                <span className="mb-summary-bullet"> • </span>
                <span>
                  <strong>بواسطة:</strong> {recordedByName.trim()}
                </span>
              </>
            )}
          </div>
        </div>
      )}

      {/* 6. Consent Checkbox */}
      <label className="mb-consent-label">
        <input
          type="checkbox"
          className="mb-consent-checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          required
        />
        <span>تم التأكد من صحة بيانات المريض وموافقته على تسجيل الموعد بالعيادة.</span>
      </label>

      {/* Error Message */}
      {error && <Notice message={error} error />}

      {/* 7. Footer Actions */}
      <div className="mb-actions-bar">
        <button
          type="button"
          className="mb-cancel-btn"
          onClick={() => (onCancel ? onCancel() : onDone())}
          disabled={busy}
        >
          إلغاء النافذة
        </button>
        <button
          type="submit"
          className="mb-submit-btn"
          disabled={
            busy ||
            (!time && !queueOnly) ||
            !name.trim() ||
            !phone.trim() ||
            recordedByName.trim().length < 2 ||
            !consent
          }
        >
          <CalendarCheck size={18} />
          <span>{busy ? 'جاري الحفظ والتسجيل...' : 'تأكيد وتسجيل الموعد في السيستم'}</span>
        </button>
      </div>
    </form>
  );
}

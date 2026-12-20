import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isDirectorRole, type PatientLastVisit, type DoctorPauseReason } from '@future/shared';
import { DoctorShiftBar } from './DoctorShiftBar';
import { DoctorPauseModal } from './DoctorPauseModal';
import { EndOfDayReportModal } from '../reports/EndOfDayReportModal';
import { InBodyCollectionModal } from '../components/InBodyCollectionModal';
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Calendar,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  FastForward,
  FileText,
  Gauge,
  Pencil,
  Play,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Stethoscope,
  Timer,
  Undo2,
  UserCheck,
  Users,
  UserX,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../components/Auth';
import { StatusBadge } from '../../../components/StatusBadge';
import { DatePicker } from '../../../components/forms/DatePicker';
import { WhatsAppIcon } from '../../../components/icons/WhatsAppIcon';
import { Button, ErrorState, Loading, Modal } from '../../../components/ui';
import {
  addDays,
  dateLabel,
  formatPrice,
  relativeDateLabel,
  timeLabel,
  today,
  whatsappUrl,
} from '../../../lib/api';
import { adminApi } from '../../../lib/portal-api';
import { ConsoleTitle } from '../components/ConsoleTitle';
import { refreshAdmin } from '../lib/cache';
import { DietPrescriptionModal } from '../prescription/DietPrescriptionModal';
import { AppointmentReview } from './AppointmentReview';
import { DailyCaseBadge } from './DailyCaseBadge';
import { AwaitingOutcomeQueue } from './AwaitingOutcomeQueue';
import { AdvancedCapacityModal } from './AdvancedCapacityModal';
import { DailyRemindersModal } from './DailyRemindersModal';
import { ManualBooking, type ManualBookingPatient } from './ManualBooking';

export function AdminAppointments() {
  const { user } = useAuth();
  const isDirector = isDirectorRole(user?.role);
  const client = useQueryClient();
  const results = useRef<HTMLHeadingElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [date, setDate] = useState('');
  const [status, setStatus] = useState('');
  const [changes, setChanges] = useState(false);
  const [service, setService] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState('');
  const [manual, setManual] = useState(false);
  const [eodReportOpen, setEodReportOpen] = useState(false);
  const [inbodyCollectionOpen, setInbodyCollectionOpen] = useState(false);
  const [quickBookingPatient, setQuickBookingPatient] = useState<ManualBookingPatient | null>(null);
  const [prescriptionPatient, setPrescriptionPatient] = useState<{
    name: string;
    phone: string;
  } | null>(null);

  const openQuickBooking = (a: {
    name: string;
    phone: string;
    whatsapp?: string;
    userId?: string | null;
    fileNumber?: number;
    age?: number | null;
    lastVisit?: PatientLastVisit;
  }) => {
    setQuickBookingPatient({
      name: a.name,
      phone: a.phone || a.whatsapp || '',
      userId: a.userId,
      fileNumber: a.fileNumber,
      age: a.age,
      lastVisit: a.lastVisit,
    });
  };

  // Agenda Date & Flexible Capacity Controls
  const todayStr = today();
  const [agendaDate, setAgendaDate] = useState<string>(todayStr);
  const [datePickerPopoverOpen, setDatePickerPopoverOpen] = useState(false);
  const [quickDayInput, setQuickDayInput] = useState('');
  const [agendaCollapsed, setAgendaCollapsed] = useState(false);
  const [capacityModalOpen, setCapacityModalOpen] = useState(false);
  const [capacityModalTab, setCapacityModalTab] = useState<'weekly' | 'specific' | 'slots'>(
    'weekly',
  );
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [busyActionRef, setBusyActionRef] = useState<string>('');

  const capacityQuery = useQuery({
    queryKey: ['admin', 'capacity', 14],
    queryFn: () => adminApi.capacity(14),
  });

  const dailyLimitData = capacityQuery.data?.dailyLimit;
  const agendaDateObj = new Date(agendaDate + 'T00:00:00');
  const jsDay = agendaDateObj.getDay(); // 0 is Sun, 1 is Mon, ... 6 is Sat
  const luxonWeekday = jsDay === 0 ? 7 : jsDay;
  const weekdayLimits = dailyLimitData?.weekdayLimits || {};
  const dateOverrides = dailyLimitData?.dateOverrides || {};
  const agendaOverride = dateOverrides[agendaDate];
  const weekdayLimit = weekdayLimits[String(luxonWeekday)];
  const clinicDefaultLimit = dailyLimitData?.maxPatients || 20;

  const effectiveAgendaLimit =
    typeof agendaOverride === 'number'
      ? agendaOverride
      : typeof weekdayLimit === 'number'
        ? weekdayLimit
        : clinicDefaultLimit;

  const handleJumpDay = (rawDay?: string) => {
    const val = rawDay ?? quickDayInput;
    const num = parseInt(val.trim(), 10);
    if (isNaN(num) || num < 1 || num > 31) return;
    const current = new Date(agendaDate + 'T00:00:00');
    const year = current.getFullYear();
    const month = current.getMonth();
    const lastDayOfMonth = new Date(year, month + 1, 0).getDate();
    const safeDay = Math.min(Math.max(1, num), lastDayOfMonth);
    const target = new Date(year, month, safeDay);
    const yyyy = target.getFullYear();
    const mm = String(target.getMonth() + 1).padStart(2, '0');
    const dd = String(target.getDate()).padStart(2, '0');
    setAgendaDate(`${yyyy}-${mm}-${dd}`);
    setDatePickerPopoverOpen(false);
    setQuickDayInput('');
  };

  // Custom Dropdown Menus states & click outside handlers
  const [serviceDropdownOpen, setServiceDropdownOpen] = useState(false);
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
  const serviceDropdownRef = useRef<HTMLDivElement>(null);
  const statusDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (serviceDropdownRef.current && !serviceDropdownRef.current.contains(e.target as Node)) {
        setServiceDropdownOpen(false);
      }
      if (statusDropdownRef.current && !statusDropdownRef.current.contains(e.target as Node)) {
        setStatusDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const STATUS_OPTIONS: Array<{
    key: string;
    label: string;
    dotColor: string;
    subLabel?: string;
  }> = [
    { key: '', label: 'جميع الحالات', dotColor: '#94a3b8' },
    {
      key: 'pending',
      label: 'بانتظار الموافقة',
      dotColor: '#f59e0b',
      subLabel: 'مؤقت / طلب جديد بانتظار الاعتماد',
    },
    {
      key: 'confirmed',
      label: 'مؤكد',
      dotColor: '#10b981',
      subLabel: 'موعد مؤكد وتم تثبيته بالعيادة',
    },
    {
      key: 'completed',
      label: 'مكتمل',
      dotColor: '#3b82f6',
      subLabel: 'تم الكشف وإنهاء الاستشارة',
    },
    {
      key: 'rejected',
      label: 'مرفوض',
      dotColor: '#ef4444',
      subLabel: 'تم رفض الموعد لعدم التوافق',
    },
    { key: 'cancelled', label: 'ملغي', dotColor: '#64748b', subLabel: 'أُلغي الحجز' },
    {
      key: 'expired',
      label: 'انتهت المهلة',
      dotColor: '#a855f7',
      subLabel: 'لم يتم الرد في الوقت المحدد',
    },
    { key: 'no_show', label: 'لم يحضر', dotColor: '#6b7280', subLabel: 'المريض لم يحضر في الموعد' },
  ];
  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);
  const query = new URLSearchParams({
    page: String(page),
    search: debounced,
    ...(date ? { date } : {}),
    ...(status ? { status } : {}),
    ...(service ? { serviceId: service } : {}),
    ...(changes ? { changes: 'true' } : {}),
  }).toString();
  const appointmentsQuery = useQuery({
    queryKey: ['admin', 'appointments', query],
    queryFn: () => adminApi.appointments(query),
    refetchInterval: 15000,
  });
  const overview = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: adminApi.overview,
    refetchInterval: 15000,
  });
  const services = useQuery({ queryKey: ['admin', 'services'], queryFn: adminApi.services });
  const counts = overview.data;

  const agendaQuery = useQuery({
    queryKey: ['admin', 'appointments', 'agenda', agendaDate],
    queryFn: () => adminApi.appointments('date=' + agendaDate + '&limit=100'),
    refetchInterval: 5000,
  });

  const remindersQuery = useQuery({
    queryKey: ['admin', 'appointments', 'agenda', todayStr],
    queryFn: () => adminApi.appointments('date=' + todayStr + '&limit=100'),
    refetchInterval: 5000,
  });
  const todayAppointments = remindersQuery.data?.appointments ?? [];

  const awaitingQuery = useQuery({
    queryKey: ['admin', 'appointments', 'awaiting-outcome'],
    queryFn: adminApi.awaitingOutcome,
    refetchInterval: 60000,
  });

  const doctorShiftQuery = useQuery({
    queryKey: ['admin', 'operations', 'doctor-shift', agendaDate],
    queryFn: () => adminApi.doctorShift(agendaDate),
    refetchInterval: 10000,
  });

  const clinicDriftQuery = useQuery({
    queryKey: ['admin', 'operations', 'clinic-drift', agendaDate],
    queryFn: () => adminApi.clinicDrift(agendaDate),
    refetchInterval: 10000,
  });

  const [pauseModalOpen, setPauseModalOpen] = useState(false);
  const [shiftBusy, setShiftBusy] = useState(false);

  const current =
    appointmentsQuery.data?.appointments.find((a) => a.reference === selected) ||
    agendaQuery.data?.appointments.find((a) => a.reference === selected) ||
    remindersQuery.data?.appointments.find((a) => a.reference === selected) ||
    awaitingQuery.data?.appointments.find((a) => a.reference === selected);
  const revealResults = () => {
    searchInputRef.current?.blur();
    if (document.activeElement instanceof HTMLElement && document.activeElement !== results.current) {
      document.activeElement.blur();
    }
    results.current?.focus({ preventScroll: true });
    results.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Live Clinic Queue & Flow Management
  const isTodayAgenda = agendaDate === todayStr;
  const [activeQueueRef, setActiveQueueRef] = useState<string>('');
  const [skipModalPatient, setSkipModalPatient] = useState<any | null>(null);
  const [skippedRefs, setSkippedRefs] = useState<string[]>([]);
  const [lobbyFilter, setLobbyFilter] = useState<'all' | 'waiting' | 'booked' | 'completed'>('all');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [actionToast, setActionToast] = useState<{
    id: number;
    text: string;
    tone: 'success' | 'warning' | 'info';
  } | null>(null);

  const showActionToast = (text: string, tone: 'success' | 'warning' | 'info' = 'success') => {
    const id = Date.now();
    setActionToast({ id, text, tone });
    window.setTimeout(() => {
      setActionToast((prev) => (prev?.id === id ? null : prev));
    }, 4500);
  };

  const slotDisplay = (a: { time: string; turnNumber?: number | null; isQueueOnly?: boolean }) =>
    a.isQueueOnly
      ? a.turnNumber
        ? `طابور اليوم · دور #${a.turnNumber}`
        : 'طابور اليوم (مرن)'
      : timeLabel(a.time);

  const isPatientPostponed = (a: {
    reference: string;
    date: string;
    queueOrder?: number | null;
  }) => {
    if (skippedRefs.includes(a.reference)) return true;
    if (typeof a.queueOrder !== 'number') return false;
    const dayThresholdMs = new Date(`${a.date}T23:59:59Z`).getTime() + 86_400_000;
    return a.queueOrder > dayThresholdMs;
  };

  const agendaAppointments = agendaQuery.data?.appointments ?? [];
  const confirmedAppointments = agendaAppointments.filter((a) => a.status === 'confirmed');
  const firstBookedTime = agendaAppointments
    .filter((a) => a.status === 'confirmed' || a.status === 'completed')
    .map((a) => a.time)
    .sort()[0];
  const completedAppointments = agendaAppointments.filter((a) => a.status === 'completed');
  const noShowAppointments = agendaAppointments.filter((a) => a.status === 'no_show');

  // Split confirmed patients into: In Session -> Physically Waiting in Lobby -> Booked (Not Arrived Yet)
  const inSessionPatients = useMemo(
    () =>
      confirmedAppointments
        .filter((a) => Boolean(a.sessionStartedAt && !a.sessionEndedAt))
        .sort(
          (x, y) =>
            new Date(y.sessionStartedAt!).getTime() - new Date(x.sessionStartedAt!).getTime(),
        ),
    [confirmedAppointments],
  );

  const waitingPatients = useMemo(
    () =>
      confirmedAppointments
        .filter((a) => Boolean(a.arrivedAt && !a.sessionStartedAt))
        .sort((x, y) => {
          const xSkip = isPatientPostponed(x) ? 1 : 0;
          const ySkip = isPatientPostponed(y) ? 1 : 0;
          if (xSkip !== ySkip) return xSkip - ySkip;
          const xOrder = x.queueSortKey ?? x.queueOrder ?? new Date(x.arrivedAt!).getTime();
          const yOrder = y.queueSortKey ?? y.queueOrder ?? new Date(y.arrivedAt!).getTime();
          return xOrder - yOrder;
        }),
    [confirmedAppointments, skippedRefs],
  );

  const notArrivedPatients = useMemo(
    () =>
      confirmedAppointments
        .filter((a) => !a.arrivedAt && !a.sessionStartedAt)
        .sort((x, y) => {
          const xSkip = isPatientPostponed(x) ? 1 : 0;
          const ySkip = isPatientPostponed(y) ? 1 : 0;
          if (xSkip !== ySkip) return xSkip - ySkip;
          if (typeof x.queueOrder === 'number' || typeof y.queueOrder === 'number') {
            const xOrder =
              x.queueSortKey ?? x.queueOrder ?? new Date(`${x.date}T${x.time}`).getTime();
            const yOrder =
              y.queueSortKey ?? y.queueOrder ?? new Date(`${y.date}T${y.time}`).getTime();
            if (xOrder !== yOrder) return xOrder - yOrder;
          }
          const timeCmp = x.time.localeCompare(y.time);
          if (timeCmp !== 0) return timeCmp;
          return (x.turnNumber || 0) - (y.turnNumber || 0);
        }),
    [confirmedAppointments, skippedRefs],
  );

  const prioritizedQueue = useMemo(() => {
    const waitingNormal = waitingPatients.filter((a) => !isPatientPostponed(a));
    const waitingSkipped = waitingPatients.filter((a) => isPatientPostponed(a));
    const unarrivedNormal = notArrivedPatients.filter((a) => !isPatientPostponed(a));
    const unarrivedSkipped = notArrivedPatients.filter((a) => isPatientPostponed(a));
    return [
      ...inSessionPatients,
      ...waitingNormal,
      ...unarrivedNormal,
      ...waitingSkipped,
      ...unarrivedSkipped,
    ];
  }, [inSessionPatients, waitingPatients, notArrivedPatients, skippedRefs]);

  const currentActivePatient = isTodayAgenda
    ? inSessionPatients[0] ||
      confirmedAppointments.find((a) => a.reference === activeQueueRef) ||
      prioritizedQueue[0] ||
      null
    : null;

  const isShiftEnded = Boolean(isTodayAgenda && doctorShiftQuery.data?.shift?.endedAt);

  const isSessionRunning = Boolean(
    currentActivePatient?.sessionStartedAt && !currentActivePatient?.sessionEndedAt,
  );

  const nextActivePatient =
    isTodayAgenda && currentActivePatient
      ? prioritizedQueue.find((a) => a.reference !== currentActivePatient.reference) || null
      : null;

  // Tick live timer every second when an active session is running or patients are waiting in lobby
  useEffect(() => {
    if (
      !isTodayAgenda ||
      (isShiftEnded && !isSessionRunning) ||
      (!isSessionRunning && waitingPatients.length === 0)
    ) {
      return;
    }
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), isSessionRunning ? 1000 : 15000);
    return () => clearInterval(id);
  }, [isTodayAgenda, isShiftEnded, isSessionRunning, waitingPatients.length]);

  const formatTimerMMSS = (startedIso?: string | null) => {
    if (!startedIso) return '00:00';
    const diffSec = Math.max(0, Math.floor((nowMs - new Date(startedIso).getTime()) / 1000));
    const mins = Math.floor(diffSec / 60);
    const secs = diffSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const elapsedMinutesSince = (iso?: string | null) => {
    if (!iso) return 0;
    return Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 60000));
  };

  const formatCairoClock = (input: string | number | Date) => {
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        timeZone: 'Africa/Cairo',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(new Date(input));
    } catch {
      return '';
    }
  };

  const todayTimeMetrics = useMemo(() => {
    const startedTimes = agendaAppointments
      .map((a) => a.sessionStartedAt)
      .filter((s): s is string => Boolean(s))
      .map((s) => new Date(s).getTime())
      .sort((a, b) => a - b);

    const actualStartMs = startedTimes[0] ?? null;

    const durations = completedAppointments
      .map((a) => a.actualDurationMinutes)
      .filter((d): d is number => typeof d === 'number' && d > 0);
    const avgDurationMins =
      durations.length > 0
        ? Math.round(durations.reduce((sum, d) => sum + d, 0) / durations.length)
        : null;

    let estimatedEndLabel: string | null = null;
    if (!isShiftEnded && avgDurationMins !== null && confirmedAppointments.length > 0) {
      const currentElapsed =
        isSessionRunning && currentActivePatient?.sessionStartedAt
          ? Math.max(
              0,
              Math.floor(
                (nowMs - new Date(currentActivePatient.sessionStartedAt).getTime()) / 60000,
              ),
            )
          : 0;
      const currentRemaining = isSessionRunning ? Math.max(1, avgDurationMins - currentElapsed) : 0;
      const otherRemainingCount = Math.max(
        0,
        confirmedAppointments.length - (isSessionRunning ? 1 : 0),
      );
      const totalRemainingMins = currentRemaining + otherRemainingCount * avgDurationMins;
      estimatedEndLabel = formatCairoClock(nowMs + totalRemainingMins * 60000);
    }

    return {
      actualStartLabel: actualStartMs ? formatCairoClock(actualStartMs) : null,
      avgDurationMins,
      waitingCount: waitingPatients.length,
      notArrivedCount: notArrivedPatients.length,
      estimatedEndLabel,
    };
  }, [
    agendaAppointments,
    completedAppointments,
    confirmedAppointments.length,
    waitingPatients.length,
    notArrivedPatients.length,
    isShiftEnded,
    isSessionRunning,
    currentActivePatient?.sessionStartedAt,
    nowMs,
  ]);

  const handleOpenDay = async () => {
    try {
      setShiftBusy(true);
      await adminApi.openClinicDay({ date: agendaDate });
      showActionToast('تم بدء اليوم — اضغط «الدكتورة وصلت» أول ما الدكتورة توصل.', 'info');
      refreshAdmin(client);
    } catch (err: any) {
      alert(err.message || 'تعذر بدء اليوم');
    } finally {
      setShiftBusy(false);
    }
  };

  const handleStartShift = async () => {
    try {
      setShiftBusy(true);
      await adminApi.startDoctorShift({ date: agendaDate });
      refreshAdmin(client);
    } catch (err: any) {
      alert(err.message || 'تعذر بدء عمل الدكتورة');
    } finally {
      setShiftBusy(false);
    }
  };

  const handleEndShift = async () => {
    if (inSessionPatients.length > 0) {
      const activeNames = inSessionPatients.map((p) => `«${p.name}»`).join('، ');
      showActionToast(
        `لا يمكن إنهاء اليوم الآن — المريض ${activeNames} ما زال داخل غرفة الكشف. يرجى الضغط على «إنهاء الكشف» أو «إرجاع للصالة» أولاً.`,
        'warning',
      );
      return;
    }
    if (!window.confirm('هل تودين تأكيد إنهاء عمل العيادة لهذا اليوم؟')) return;
    try {
      setShiftBusy(true);
      await adminApi.endDoctorShift({ date: agendaDate });
      showActionToast('تم تسجيل انتهاء عمل اليوم وإيقاف غرفة الكشف الحية.', 'info');
      refreshAdmin(client);
    } catch (err: any) {
      showActionToast(err.message || 'تعذر إنهاء العمل', 'warning');
    } finally {
      setShiftBusy(false);
    }
  };

  const handleConfirmPause = async (reason: DoctorPauseReason, notes: string) => {
    try {
      setShiftBusy(true);
      await adminApi.pauseDoctorShift({ date: agendaDate, reason, notes });
      setPauseModalOpen(false);
      refreshAdmin(client);
    } catch (err: any) {
      alert(err.message || 'تعذر تسجيل التوقف المؤقت');
    } finally {
      setShiftBusy(false);
    }
  };

  const handleResumeShift = async () => {
    try {
      setShiftBusy(true);
      await adminApi.resumeDoctorShift({ date: agendaDate });
      refreshAdmin(client);
    } catch (err: any) {
      alert(err.message || 'تعذر استئناف العمل');
    } finally {
      setShiftBusy(false);
    }
  };

  const handleResetShift = async () => {
    if (!window.confirm('هل تريد التراجع عن بدء اليوم وإرجاع العداد كما كان قبل البدء؟')) return;
    try {
      setShiftBusy(true);
      await adminApi.resetDoctorShift({ date: agendaDate });
      showActionToast('تم التراجع عن بدء اليوم وإرجاع كل شيء كما كان.', 'info');
      refreshAdmin(client);
    } catch (err: any) {
      alert(err.message || 'تعذر التراجع عن بدء اليوم');
    } finally {
      setShiftBusy(false);
    }
  };

  const handleCheckIn = async (patient: any) => {
    try {
      setBusyActionRef(patient.reference);
      await adminApi.decision(patient.reference, { action: 'check_in' });
      showActionToast(`تم تسجيل وصول «${patient.name}» لصالة الانتظار بنجاح.`, 'success');
      refreshAdmin(client);
    } catch (err: any) {
      alert(err.message || 'تعذر تسجيل وصول المريض');
    } finally {
      setBusyActionRef('');
    }
  };

  const handleUndoCheckIn = async (patient: any) => {
    try {
      setBusyActionRef(patient.reference);
      await adminApi.decision(patient.reference, { action: 'undo_check_in' });
      setSkippedRefs((prev) => prev.filter((r) => r !== patient.reference));
      showActionToast(`تم التراجع عن تسجيل وصول «${patient.name}».`, 'info');
      refreshAdmin(client);
    } catch (err: any) {
      alert(err.message || 'تعذر التراجع عن تسجيل الوصول');
    } finally {
      setBusyActionRef('');
    }
  };

  const handleStartSession = async (patient: any) => {
    const shift = doctorShiftQuery.data?.shift;
    const isDayOpened = Boolean(shift?.dayOpenedAt || shift?.startedAt);
    const isDoctorArrived = Boolean(shift?.startedAt);
    if (shift?.endedAt) {
      showActionToast(
        'تم إنهاء عمل اليوم بالفعل — اضغط «إعادة فتح اليوم» بالأعلى أولاً قبل بدء كشف جديد.',
        'warning',
      );
      return;
    }
    if (!isDayOpened) {
      showActionToast('يجب الضغط على «بدء اليوم» بالأعلى أولاً قبل بدء أي كشف.', 'warning');
      return;
    }
    if (!isDoctorArrived) {
      showActionToast(
        'يجب الضغط على «الدكتورة وصلت» بالأعلى أولاً قبل إدخال الحالة لغرفة الكشف.',
        'warning',
      );
      return;
    }
    try {
      setBusyActionRef(patient.reference);
      await adminApi.decision(patient.reference, { action: 'start_session' });
      setActiveQueueRef(patient.reference);
      setSkippedRefs((prev) => prev.filter((r) => r !== patient.reference));
      showActionToast(`بدأ كشف «${patient.name}» داخل غرفة الكشف الآن.`, 'success');
      refreshAdmin(client);
    } catch (err: any) {
      showActionToast(err.message || 'تعذر بدء الكشف', 'warning');
    } finally {
      setBusyActionRef('');
    }
  };

  const handleUndoStartSession = async (patient: any) => {
    try {
      setBusyActionRef(patient.reference);
      await adminApi.decision(patient.reference, { action: 'undo_start_session' });
      setActiveQueueRef('');
      showActionToast(`تم إرجاع «${patient.name}» إلى صالة الانتظار.`, 'info');
      refreshAdmin(client);
    } catch (err: any) {
      alert(err.message || 'تعذر إرجاع الحالة للصالة');
    } finally {
      setBusyActionRef('');
    }
  };

  const handleMoveWaiting = async (reference: string, direction: 'up' | 'down') => {
    const idx = waitingPatients.findIndex((p) => p.reference === reference);
    if (idx === -1) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= waitingPatients.length) return;

    const reordered = [...waitingPatients];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);

    try {
      setBusyActionRef(reference);
      await adminApi.reorderQueue(reordered.map((p) => p.reference));
      setSkippedRefs((prev) => prev.filter((r) => r !== reference));
      showActionToast(`تم تحديث ترتيب «${moved.name}» في صالة الانتظار.`, 'success');
      refreshAdmin(client);
    } catch (err: any) {
      alert(err.message || 'تعذر إعادة ترتيب الصالة');
    } finally {
      setBusyActionRef('');
    }
  };

  const handleCompleteAndNext = async (patient: any, startNextImmediately = false) => {
    try {
      let creditUsed: number | undefined;
      const patientCredit =
        typeof patient.patientCreditBalance === 'number' ? patient.patientCreditBalance : 0;
      const visitPrice = typeof patient.price === 'number' ? patient.price : 0;
      if (patientCredit > 0 && visitPrice > 0) {
        const deductable = Math.min(patientCredit, visitPrice);
        const netCash = Math.max(0, visitPrice - deductable);
        const confirmed = window.confirm(
          `المريض «${patient.name}» له رصيد متاح (${patientCredit} ج.م).\nهل تريد خصم ${deductable} ج.م من رصيده الآن (المطلوب نقداً: ${netCash} ج.م)؟\n\nاضغط «موافق» للخصم، أو «إلغاء» لإنهاء الكشف بدون خصم الرصيد.`,
        );
        if (confirmed) {
          creditUsed = deductable;
        }
      }

      setBusyActionRef(patient.reference);
      await adminApi.decision(patient.reference, {
        action: 'complete',
        ...(creditUsed ? { creditUsed } : {}),
      });
      if (startNextImmediately && nextActivePatient) {
        await adminApi.decision(nextActivePatient.reference, { action: 'start_session' });
        setActiveQueueRef(nextActivePatient.reference);
        showActionToast(
          `تم إنهاء كشف «${patient.name}» وبدأ كشف «${nextActivePatient.name}» الآن.`,
          'success',
        );
      } else if (nextActivePatient) {
        setActiveQueueRef(nextActivePatient.reference);
        showActionToast(
          `تم إنهاء كشف «${patient.name}» وانتقل الدور إلى «${nextActivePatient.name}».`,
          'success',
        );
      } else {
        setActiveQueueRef('');
        showActionToast(`تم إنهاء كشف «${patient.name}» بنجاح.`, 'success');
      }
      setSkippedRefs((prev) => prev.filter((r) => r !== patient.reference));
      refreshAdmin(client);
    } catch (err: any) {
      alert(err.message || 'تعذر تسجيل اكتمال الكشف');
    } finally {
      setBusyActionRef('');
    }
  };

  const handleConfirmNoShowAndNext = async (patient: any) => {
    try {
      setBusyActionRef(patient.reference);
      await adminApi.decision(patient.reference, { action: 'no_show' });
      const wasActive = currentActivePatient?.reference === patient.reference;
      const replacement = prioritizedQueue.find((a) => a.reference !== patient.reference) || null;
      if (wasActive) {
        setActiveQueueRef(replacement ? replacement.reference : '');
      }
      setSkippedRefs((prev) => prev.filter((r) => r !== patient.reference));
      setSkipModalPatient(null);
      showActionToast(
        wasActive && replacement
          ? `تم تسجيل عدم حضور «${patient.name}» وانتقل الدور إلى «${replacement.name}».`
          : `تم تسجيل عدم حضور «${patient.name}» وإغلاق الموعد.`,
        'warning',
      );
      refreshAdmin(client);
    } catch (err: any) {
      alert(err.message || 'تعذر تسجيل عدم الحضور');
    } finally {
      setBusyActionRef('');
    }
  };

  const handlePostponeAndNext = async (patient: any, skipSteps?: number) => {
    const isEndOfQueue = !skipSteps || skipSteps >= 999;
    const wasActive = currentActivePatient?.reference === patient.reference;
    const replacement =
      prioritizedQueue.find((a) => a.reference !== patient.reference && !isPatientPostponed(a)) ||
      prioritizedQueue.find((a) => a.reference !== patient.reference) ||
      null;
    const stepText = skipSteps === 1 ? 'دور واحد' : skipSteps === 2 ? 'دورين' : 'لآخر الدور';
    try {
      setBusyActionRef(patient.reference);
      await adminApi.decision(patient.reference, {
        action: 'skip_queue',
        reason: isEndOfQueue
          ? 'تخطي مؤقت لتقديم الحالات الحاضرة بالصالة'
          : `تأجيل ${stepText} في طابور اليوم`,
        ...(skipSteps ? { skipSteps } : {}),
      });
      if (isEndOfQueue) {
        setSkippedRefs((prev) =>
          prev.includes(patient.reference) ? prev : [...prev, patient.reference],
        );
      } else {
        setSkippedRefs((prev) => prev.filter((r) => r !== patient.reference));
      }
      if (wasActive && replacement) {
        setActiveQueueRef(replacement.reference);
      }
      setSkipModalPatient(null);
      showActionToast(
        isEndOfQueue
          ? wasActive && replacement
            ? `تم تأجيل دور «${patient.name}» لآخر القائمة، وانتقل الدور الآن إلى «${replacement.name}».`
            : `تم تأجيل دور «${patient.name}» لآخر القائمة مع بقاء حجزه قائماً.`
          : `تم تأجيل دور «${patient.name}» بمقدار ${stepText} في الطابور.`,
        'info',
      );
      refreshAdmin(client);
    } catch (err: any) {
      alert(err.message || 'تعذر تأجيل دور المريض');
      setSkipModalPatient(null);
    } finally {
      setBusyActionRef('');
    }
  };

  const agendaBookedCount = agendaQuery.data?.appointments.length ?? 0;
  const agendaRemainingSeats = Math.max(0, effectiveAgendaLimit - agendaBookedCount);
  const isCustomAgendaDate = Boolean(agendaOverride);
  return (
    <>
      {actionToast && (
        <div
          className={`admin-floating-toast ${actionToast.tone === 'info' ? 'is-info' : actionToast.tone === 'warning' ? 'is-warning' : ''}`}
          role="status"
          aria-live="polite"
        >
          <CheckCircle2 size={17} aria-hidden="true" />
          <span>{actionToast.text}</span>
          <button
            type="button"
            className="admin-floating-toast-close"
            onClick={() => setActionToast(null)}
            aria-label="إغلاق الإشعار"
          >
            <X size={15} />
          </button>
        </div>
      )}
      <ConsoleTitle title="المواعيد وطلبات الحجز">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <Button onClick={() => setInbodyCollectionOpen(true)} kind="secondary" icon={false}>
            <Activity size={17} /> تحصيل InBody
          </Button>
          <Button onClick={() => setEodReportOpen(true)} kind="secondary" icon={false}>
            <FileText size={17} /> تقرير نهاية اليوم
          </Button>
          <Button onClick={() => setManual(true)} icon={false}>
            <Plus size={18} /> إضافة موعد يدوي
          </Button>
        </div>
      </ConsoleTitle>
      {/* جدول مواعيد اليوم · المطلوب منكِ اليوم (today's work comes first) */}
      <section className="today-agenda-section">
        {/* Modern Unified Chamber Hero Header */}
        <div className="today-chamber-hero-card">
          <div className="today-chamber-accent-line" />
          <div className="today-chamber-header-row">
            {/* Right: Title & Live Meta */}
            <div className="today-chamber-title-group">
              <div className="today-chamber-icon-box" aria-hidden="true">
                <CalendarDays size={22} />
              </div>
              <div className="today-chamber-titles">
                <div className="today-chamber-title-line">
                  <h2 className="today-chamber-heading">
                    {agendaDate === todayStr
                      ? 'جدول مواعيد اليوم • المطلوب منك اليوم'
                      : `جدول مواعيد: ${dateLabel(agendaDate)}`}
                  </h2>
                  <span className="today-chamber-count-badge">
                    <span className="today-agenda-pulse-dot" />
                    <span>
                      {agendaBookedCount} موعد مسجل {isTodayAgenda ? 'اليوم' : ''}
                    </span>
                  </span>
                  {agendaDate !== todayStr && (
                    <button
                      type="button"
                      className="today-back-to-now-btn"
                      onClick={() => setAgendaDate(todayStr)}
                      title="العودة لمواعيد اليوم"
                    >
                      <RotateCcw size={13} />
                      <span>العودة لليوم</span>
                    </button>
                  )}
                </div>
                <div className="today-chamber-sub-line">
                  <span className="today-chamber-date-tag">
                    <Calendar size={13} />
                    <span>
                      {dateLabel(agendaDate, {
                        weekday: 'long',
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })}
                    </span>
                  </span>
                  <span className="today-chamber-sep">•</span>
                  <div className="today-chamber-capacity-inline">
                    <Gauge size={13} />
                    <span>
                      سعة {agendaDate === todayStr ? 'اليوم' : 'المحدد'}:{' '}
                      <strong>{effectiveAgendaLimit} حالة</strong>
                      {isCustomAgendaDate && <span className="today-custom-badge"> (مخصصة)</span>}
                    </span>
                    <span className="today-chamber-sep">•</span>
                    <span>
                      المتبقي:{' '}
                      <strong
                        className={agendaRemainingSeats <= 3 ? 'text-urgent' : 'text-emerald'}
                      >
                        {agendaRemainingSeats} مقعد
                      </strong>
                    </span>
                    <button
                      type="button"
                      className="today-chamber-edit-cap-btn"
                      onClick={() => {
                        setCapacityModalTab('weekly');
                        setCapacityModalOpen(true);
                      }}
                      title="تعديل السعة الاختيارية وفواصل المواعيد"
                    >
                      <Pencil size={11} />
                      <span>تعديل السعة</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Left: Modern Navigation & Controls Toolbar */}
            <div className="today-chamber-tools-group">
              <div className="today-nav-cluster" role="group" aria-label="التنقل بين الأيام">
                <button
                  type="button"
                  className="btn-today-nav is-prev"
                  onClick={() => setAgendaDate(addDays(agendaDate, -1))}
                  title="اليوم السابق"
                >
                  <ChevronRight size={15} />
                  <span>السابق</span>
                </button>

                <button
                  type="button"
                  className={`btn-today-nav is-picker-toggle ${datePickerPopoverOpen ? 'is-active' : ''}`}
                  onClick={() => setDatePickerPopoverOpen(!datePickerPopoverOpen)}
                  title="اختيار يوم محدد من التقويم"
                >
                  <CalendarDays size={14} />
                  <span>تحديد تاريخ</span>
                </button>

                <button
                  type="button"
                  className="btn-today-nav is-next"
                  onClick={() => setAgendaDate(addDays(agendaDate, 1))}
                  title="اليوم التالي"
                >
                  <span>التالي</span>
                  <ChevronLeft size={15} />
                </button>
              </div>

              <button
                type="button"
                className={`btn-today-collapse-toggle ${agendaCollapsed ? 'is-collapsed' : ''}`}
                onClick={() => setAgendaCollapsed(!agendaCollapsed)}
                aria-expanded={!agendaCollapsed}
                title={agendaCollapsed ? 'فتح وعرض جدول مرضى اليوم' : 'إخفاء وطي جدول مرضى اليوم'}
              >
                <span>{agendaCollapsed ? 'عرض المرضى' : 'إخفاء المرضى'}</span>
                <ChevronDown
                  size={15}
                  className={`collapse-icon ${agendaCollapsed ? 'is-flipped' : ''}`}
                />
              </button>
            </div>
          </div>
        </div>

        {agendaCollapsed ? (
          <div
            className="agenda-collapsed-banner"
            role="button"
            tabIndex={0}
            onClick={() => setAgendaCollapsed(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') setAgendaCollapsed(false);
            }}
            title="انقري لإعادة فتح وعرض قائمة مرضى اليوم"
          >
            <div className="acb-content">
              <span className="acb-dot" />
              <span className="acb-text">
                تم إخفاء قائمة المرضى مؤقتاً ({agendaBookedCount} حالات مسجلة) • اضغطي هنا أو على
                السهم لإعادة فتح القائمة
              </span>
            </div>
            <span className="acb-action">
              <span>عرض الآن</span>
              <ChevronDown size={15} />
            </span>
          </div>
        ) : (
          <>
            {/* Date Picker Popover Panel */}
            {datePickerPopoverOpen && (
              <div className="agenda-datepicker-popover">
                <div className="agenda-popover-header">
                  <div className="agenda-popover-title">
                    <CalendarDays size={18} />
                    <span>تحديد اليوم المطلوب عرضه في جدول المواعيد</span>
                  </div>
                  <button
                    type="button"
                    className="agenda-popover-close"
                    onClick={() => setDatePickerPopoverOpen(false)}
                    aria-label="إغلاق"
                  >
                    <X size={18} />
                  </button>
                </div>

                {/* Quick Day Number Input (e.g. Type "20" or "15") & Custom Arabic DatePicker */}
                <div className="agenda-day-jump-row">
                  <div className="agenda-jump-subrow">
                    <span className="agenda-jump-label">
                      <Zap size={16} />
                      اكتب رقم اليوم (مثال 15 أو 20):
                    </span>
                    <div className="agenda-jump-input-group">
                      <input
                        type="number"
                        min={1}
                        max={31}
                        placeholder="20"
                        value={quickDayInput}
                        onChange={(e) => setQuickDayInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleJumpDay();
                          }
                        }}
                        className="agenda-jump-input"
                        dir="ltr"
                      />
                      <button
                        type="button"
                        className="agenda-jump-btn"
                        onClick={() => handleJumpDay()}
                        title="الانتقال الفوري إلى اليوم المحدد"
                      >
                        <Zap size={14} />
                        <span>انتقال سريع</span>
                      </button>
                    </div>
                  </div>

                  {/* Integrated Custom Luxury Arabic DatePicker */}
                  <div className="agenda-custom-picker-section">
                    <span className="agenda-jump-label">أو اختاري مباشرة من التقويم:</span>
                    <div className="agenda-datepicker-holder">
                      <DatePicker
                        value={agendaDate}
                        onChange={(newDate) => {
                          if (newDate) {
                            setAgendaDate(newDate);
                            setDatePickerPopoverOpen(false);
                          }
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Quick 7-Day Shortcuts */}
                <div className="agenda-shortcuts-grid">
                  <span style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>
                    أيام سريعة:
                  </span>
                  {[0, 1, 2, 3, 4, 5, 6].map((offset) => {
                    const d = addDays(todayStr, offset);
                    const isSelectedDay = d === agendaDate;
                    const isTodayD = d === todayStr;
                    return (
                      <button
                        key={d}
                        type="button"
                        className={`agenda-day-chip ${isSelectedDay ? 'is-chosen' : ''}`}
                        onClick={() => {
                          setAgendaDate(d);
                          setDatePickerPopoverOpen(false);
                        }}
                      >
                        <span>
                          {isTodayD
                            ? 'اليوم'
                            : offset === 1
                              ? 'غداً'
                              : dateLabel(d, { weekday: 'short' })}
                        </span>
                        <span className="chip-count" dir="ltr">
                          {d.split('-')[2]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {agendaQuery.isPending ? (
              <Loading />
            ) : !agendaQuery.data?.appointments.length ? (
              <div className="today-empty-state">
                <Calendar size={24} color="#3c7348" />
                <strong>لا توجد مواعيد مسجلة ليوم {dateLabel(agendaDate)} حتى الآن</strong>
                <small>
                  جدول هذا اليوم مريح وهادئ، تظهر الحجوزات المؤكدة هنا فور تسجيلها أو حجزها.
                </small>
              </div>
            ) : (
              <>
                {/* Future / Past Day Preview Notice */}
                {!isTodayAgenda && (
                  <div className="agenda-future-preview-banner">
                    <div className="afpb-info">
                      <CalendarDays size={18} />
                      <span>
                        {agendaDate > todayStr
                          ? `معاينة جدول مواعيد قادمة ليوم ${dateLabel(agendaDate)} (${agendaBookedCount} مواعيد مسجلة)`
                          : `أرشيف مواعيد سابقة ليوم ${dateLabel(agendaDate)}`}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn-back-to-today"
                      onClick={() => setAgendaDate(todayStr)}
                      title="العودة لمتابعة كشوفات اليوم المباشرة"
                    >
                      <RotateCcw size={14} />
                      <span>
                        العودة لمواعيد اليوم ({dateLabel(todayStr, { weekday: 'short' })})
                      </span>
                    </button>
                  </div>
                )}

                {/* Doctor Shift & Schedule Drift Control Bar */}
                {isTodayAgenda && (
                  <DoctorShiftBar
                    shift={doctorShiftQuery.data?.shift}
                    drift={clinicDriftQuery.data}
                    isToday={isTodayAgenda}
                    onOpenDay={handleOpenDay}
                    onStartShift={handleStartShift}
                    onEndShift={handleEndShift}
                    onResetShift={handleResetShift}
                    canResetShift={completedAppointments.length === 0 && !isSessionRunning}
                    onOpenPauseModal={() => setPauseModalOpen(true)}
                    onResumeShift={handleResumeShift}
                    isBusy={shiftBusy}
                    firstBookedTime={firstBookedTime}
                  />
                )}

                {/* Daily Time-Pulse Bento KPI Strip (نبض الوقت الفعلي لليوم) */}
                {isTodayAgenda && agendaAppointments.length > 0 && (
                  <div className="clinic-time-pulse-bar" aria-label="ملخص الوقت الفعلي بالعيادة">
                    <div className="ctp-card">
                      <span className="ctp-icon is-start" aria-hidden="true">
                        <Clock size={15} />
                      </span>
                      <div className="ctp-body">
                        <span className="ctp-label">بداية الكشف الفعلي</span>
                        <strong className="ctp-value" dir="auto">
                          {todayTimeMetrics.actualStartLabel || 'لم يبدأ بعد'}
                        </strong>
                      </div>
                    </div>

                    <div className="ctp-card">
                      <span className="ctp-icon is-avg" aria-hidden="true">
                        <Timer size={15} />
                      </span>
                      <div className="ctp-body">
                        <span className="ctp-label">متوسط مدة الكشف</span>
                        <strong className="ctp-value">
                          {todayTimeMetrics.avgDurationMins !== null
                            ? `${todayTimeMetrics.avgDurationMins} دقيقة`
                            : 'بعد أول كشف'}
                        </strong>
                      </div>
                    </div>

                    <div className="ctp-card is-accent">
                      <span className="ctp-icon is-lobby" aria-hidden="true">
                        <UserCheck size={15} />
                      </span>
                      <div className="ctp-body">
                        <span className="ctp-label">في الصالة الآن</span>
                        <strong className="ctp-value is-highlight">
                          {todayTimeMetrics.waitingCount} حالة
                        </strong>
                      </div>
                    </div>

                    <div className="ctp-card">
                      <span className="ctp-icon is-pending" aria-hidden="true">
                        <Users size={15} />
                      </span>
                      <div className="ctp-body">
                        <span className="ctp-label">لم يصلوا بعد</span>
                        <strong className="ctp-value">
                          {todayTimeMetrics.notArrivedCount} حالة
                        </strong>
                      </div>
                    </div>

                    {todayTimeMetrics.estimatedEndLabel && (
                      <div className="ctp-card is-eta-card">
                        <span className="ctp-icon is-eta" aria-hidden="true">
                          <Timer size={15} />
                        </span>
                        <div className="ctp-body">
                          <span className="ctp-label">الانتهاء المتوقع</span>
                          <strong className="ctp-value is-eta">
                            ~ {todayTimeMetrics.estimatedEndLabel}
                          </strong>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Live Clinic Chamber (غرفة الكشف الحية ومسار الدور التلقائي - خاص باليوم فقط) */}
                {isTodayAgenda && isShiftEnded && !isSessionRunning
                  ? confirmedAppointments.length > 0 && (
                      <div className="live-clinic-chamber is-shift-ended">
                        <div className="live-chamber-header">
                          <div className="live-pulse-badge is-ended">
                            <span className="live-pulse-dot-ended" aria-hidden="true" />
                            <span>غرفة الكشف الحية • انتهى عمل اليوم</span>
                          </div>
                          <div className="live-queue-stats" role="status" aria-atomic="true">
                            <span className="live-stat-pill is-completed">
                              {completedAppointments.length} مكتملة
                            </span>
                            {waitingPatients.length > 0 && (
                              <span className="live-stat-pill">
                                {waitingPatients.length} بالصالة
                              </span>
                            )}
                            {notArrivedPatients.length > 0 && (
                              <span className="live-stat-pill">
                                {notArrivedPatients.length} لم يصلوا
                              </span>
                            )}
                            {noShowAppointments.length > 0 && (
                              <span className="live-stat-pill is-noshow">
                                {noShowAppointments.length} لم يحضر
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="live-chamber-ended-body">
                          <div className="live-ended-summary">
                            <strong>
                              تم تسجيل انتهاء عمل العيادة لهذا اليوم وإيقاف العدادات الحية
                            </strong>
                            <p>
                              {waitingPatients.length + notArrivedPatients.length > 0
                                ? `يتبقى ${waitingPatients.length + notArrivedPatients.length} حالة مؤكدة لم تبدأ جلساتها؛ يمكنك مراجعة تقرير نهاية اليوم أو إعادة فتح اليوم لاستقبال كشوفات إضافية.`
                                : 'يمكنك مراجعة تقرير نهاية اليوم أو إعادة فتح اليوم في حال الرغبة باستقبال كشوفات إضافية.'}
                            </p>
                          </div>
                          <div className="live-chamber-ended-actions">
                            <button
                              type="button"
                              className="btn-live-tool"
                              onClick={() => setEodReportOpen(true)}
                            >
                              <FileText size={14} aria-hidden="true" />
                              <span>تقرير نهاية اليوم</span>
                            </button>
                            <button
                              type="button"
                              className="btn-live-complete-next"
                              disabled={shiftBusy}
                              onClick={() => void handleStartShift()}
                            >
                              <Play size={14} aria-hidden="true" />
                              <span>إعادة فتح اليوم</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  : isTodayAgenda &&
                    currentActivePatient && (
                      <div
                        className={`live-clinic-chamber ${isSessionRunning ? 'is-running' : ''}`}
                      >
                        <div className="live-chamber-header">
                          <div className="live-pulse-badge">
                            <span className="live-pulse-dot-green" aria-hidden="true" />
                            <span>
                              {isSessionRunning
                                ? 'غرفة الكشف الحية • جلسة جارية الآن'
                                : 'غرفة الكشف الحية • جاهز لاستقبال الحالة التالية'}
                            </span>
                          </div>
                          <div className="live-queue-stats" role="status" aria-atomic="true">
                            <span className="live-stat-pill is-primary">
                              الدور الحالي: {completedAppointments.length + 1} من{' '}
                              {agendaAppointments.length}
                            </span>
                            <span className="live-stat-pill is-completed">
                              {completedAppointments.length} مكتملة
                            </span>
                            <span className="live-stat-pill">{waitingPatients.length} بالصالة</span>
                            {noShowAppointments.length > 0 && (
                              <span className="live-stat-pill is-noshow">
                                {noShowAppointments.length} لم يحضر
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="live-chamber-body">
                          <div className="live-chamber-patient-info">
                            <span className="live-chamber-avatar" aria-hidden="true">
                              {currentActivePatient.name.slice(0, 1)}
                            </span>
                            <div className="live-chamber-details">
                              <div className="live-chamber-name-row">
                                <h3 className="live-chamber-name">{currentActivePatient.name}</h3>
                                <DailyCaseBadge number={currentActivePatient.dailyCaseNumber} />
                                <span className="live-chamber-badge-service">
                                  {currentActivePatient.serviceTitle}
                                </span>
                                {typeof currentActivePatient.age === 'number' &&
                                  currentActivePatient.age > 0 && (
                                    <span
                                      className="live-chamber-badge-file"
                                      style={{
                                        background: '#ecfdf5',
                                        color: '#065f46',
                                        borderColor: '#a7f3d0',
                                      }}
                                    >
                                      {currentActivePatient.age} سنة
                                    </span>
                                  )}
                                {currentActivePatient.fileNumber && (
                                  <span className="live-chamber-badge-file">
                                    ملف #{currentActivePatient.fileNumber}
                                  </span>
                                )}
                                <span
                                  style={{
                                    fontSize: '11px',
                                    background:
                                      currentActivePatient.bookingSource === 'admin'
                                        ? '#f0fdf4'
                                        : '#eff6ff',
                                    color:
                                      currentActivePatient.bookingSource === 'admin'
                                        ? '#166534'
                                        : '#1d4ed8',
                                    fontWeight: 750,
                                    padding: '2px 8px',
                                    borderRadius: '6px',
                                    border: `1px solid ${currentActivePatient.bookingSource === 'admin' ? '#bbf7d0' : '#bfdbfe'}`,
                                  }}
                                >
                                  {currentActivePatient.bookingSource === 'admin'
                                    ? 'تسجيل إداري'
                                    : 'حجز من الموقع'}
                                </span>
                                {!isSessionRunning && (
                                  <span
                                    className={`live-lobby-stage-badge ${
                                      currentActivePatient.arrivedAt
                                        ? 'is-arrived'
                                        : 'is-pending-arrival'
                                    }`}
                                  >
                                    {currentActivePatient.arrivedAt
                                      ? `بالصالة منذ ${elapsedMinutesSince(currentActivePatient.arrivedAt)} د`
                                      : 'لم يسجل وصول بعد'}
                                  </span>
                                )}
                                {isPatientPostponed(currentActivePatient) && (
                                  <span className="today-tag-postponed">
                                    <Clock size={11} aria-hidden="true" />
                                    <span>مؤجل لآخر الدور</span>
                                  </span>
                                )}
                              </div>
                              <div className="live-chamber-meta">
                                <span className="live-chamber-time-highlight">
                                  <Clock size={13} aria-hidden="true" />
                                  {currentActivePatient.isQueueOnly
                                    ? slotDisplay(currentActivePatient)
                                    : `ميعاد الحجز: ${slotDisplay(currentActivePatient)}`}
                                </span>
                                {currentActivePatient.arrivedAt && (
                                  <span>
                                    • وصل: {formatCairoClock(currentActivePatient.arrivedAt)}
                                  </span>
                                )}
                                {currentActivePatient.sessionStartedAt && (
                                  <span>
                                    • بدأ: {formatCairoClock(currentActivePatient.sessionStartedAt)}
                                  </span>
                                )}
                                <span dir="ltr">• {currentActivePatient.phone}</span>
                              </div>
                            </div>
                          </div>

                          {isSessionRunning &&
                            currentActivePatient.sessionStartedAt &&
                            (() => {
                              const mins = elapsedMinutesSince(
                                currentActivePatient.sessionStartedAt,
                              );
                              const timerState =
                                mins >= 25 ? 'is-overtime' : mins >= 15 ? 'is-long' : 'is-normal';
                              const timerStatusText =
                                mins >= 25
                                  ? 'تجاوز 25 د'
                                  : mins >= 15
                                    ? 'جلسة مطوّلة'
                                    : 'مدة طبيعية';
                              return (
                                <div
                                  className={`live-stopwatch-card ${timerState}`}
                                  aria-label={`مدة الكشف الحالية ${mins} دقيقة`}
                                >
                                  <div className="lsc-top">
                                    <Timer size={14} aria-hidden="true" />
                                    <span>مدة الكشف الحالية</span>
                                  </div>
                                  <div className="lsc-digits" dir="ltr">
                                    {formatTimerMMSS(currentActivePatient.sessionStartedAt)}
                                  </div>
                                  <span className="lsc-state-label">{timerStatusText}</span>
                                </div>
                              );
                            })()}

                          <div className="live-chamber-actions">
                            {isSessionRunning ? (
                              <>
                                <button
                                  type="button"
                                  className="btn-live-complete-next"
                                  disabled={busyActionRef === currentActivePatient.reference}
                                  onClick={() =>
                                    void handleCompleteAndNext(currentActivePatient, false)
                                  }
                                  title="إنهاء الكشف الحالي وحفظ المدة الفعلية وإغلاق الزيارة كمكتملة"
                                >
                                  <CheckCircle2 size={16} />
                                  <span>
                                    {busyActionRef === currentActivePatient.reference
                                      ? 'جارِ إنهاء الكشف...'
                                      : 'إنهاء الكشف'}
                                  </span>
                                </button>
                                {nextActivePatient && nextActivePatient.arrivedAt && (
                                  <button
                                    type="button"
                                    className="btn-live-complete-and-start"
                                    disabled={busyActionRef === currentActivePatient.reference}
                                    onClick={() =>
                                      void handleCompleteAndNext(currentActivePatient, true)
                                    }
                                    title="إنهاء الكشف الحالي وبدء عداد الحالة التالية المنتظرة في الصالة فوراً"
                                  >
                                    <Play size={14} />
                                    <span>إنهاء وبدء التالي</span>
                                    <ArrowLeft size={14} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="btn-live-undo-start"
                                  disabled={busyActionRef === currentActivePatient.reference}
                                  onClick={() => void handleUndoStartSession(currentActivePatient)}
                                  title="إيقاف العداد وإرجاع الحالة إلى صالة الانتظار"
                                >
                                  <Undo2 size={14} />
                                  <span>إرجاع للصالة</span>
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className="btn-live-complete-next"
                                  disabled={busyActionRef === currentActivePatient.reference}
                                  onClick={() => void handleStartSession(currentActivePatient)}
                                  title="دخول المريض غرفة الكشف وتشغيل العداد الحي"
                                >
                                  <Play size={15} />
                                  <span>
                                    {busyActionRef === currentActivePatient.reference
                                      ? 'جارِ البدء...'
                                      : 'بدء الكشف الآن'}
                                  </span>
                                </button>
                                {!currentActivePatient.arrivedAt && (
                                  <button
                                    type="button"
                                    className="btn-live-checkin"
                                    disabled={busyActionRef === currentActivePatient.reference}
                                    onClick={() => void handleCheckIn(currentActivePatient)}
                                    title="تسجيل وصول المريض لصالة الانتظار"
                                  >
                                    <UserCheck size={14} />
                                    <span>وصل العيادة</span>
                                  </button>
                                )}
                              </>
                            )}

                            <button
                              type="button"
                              className="btn-live-skip-next"
                              disabled={busyActionRef === currentActivePatient.reference}
                              onClick={() => setSkipModalPatient(currentActivePatient)}
                              title="تخطي هذه الحالة إذا لم تحضر أو تأجيلها لنهاية الطابور"
                            >
                              <FastForward size={14} />
                              <span>تخطي</span>
                            </button>

                            <div className="live-tools-group">
                              <button
                                type="button"
                                className="btn-live-tool"
                                onClick={() =>
                                  setPrescriptionPatient({
                                    name: currentActivePatient.name,
                                    phone:
                                      currentActivePatient.whatsapp || currentActivePatient.phone,
                                  })
                                }
                                title="تحرير روشتة دايت سريعة"
                              >
                                <Printer size={14} />
                                <span>روشتة دايت</span>
                              </button>

                              <a
                                href={whatsappUrl(
                                  currentActivePatient.whatsapp || currentActivePatient.phone,
                                  `أهلاً بك ${currentActivePatient.name}، معك د. رنا الشوري - مركز المستقبل بخصوص موعدك اليوم.`,
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn-live-tool"
                                title="مراسلة عبر واتساب"
                              >
                                <WhatsAppIcon size={14} color="#166534" />
                                <span>واتساب</span>
                              </a>
                            </div>
                          </div>
                        </div>

                        {nextActivePatient && (
                          <div
                            className={`live-chamber-next-bar ${nextActivePatient.arrivedAt ? 'is-arrived' : ''}`}
                          >
                            <div className="live-next-identity">
                              <span className="live-next-avatar" aria-hidden="true">
                                {nextActivePatient.name.slice(0, 1)}
                              </span>
                              <div className="live-next-stack">
                                <div className="live-next-row-top">
                                  <span
                                    className={`live-next-tag ${nextActivePatient.arrivedAt ? 'is-arrived' : 'is-scheduled'}`}
                                  >
                                    {nextActivePatient.arrivedAt ? (
                                      <UserCheck size={11} aria-hidden="true" />
                                    ) : (
                                      <Clock size={11} aria-hidden="true" />
                                    )}
                                    <span>
                                      {nextActivePatient.arrivedAt
                                        ? 'التالي بالصالة'
                                        : 'التالي بالجدول'}
                                    </span>
                                  </span>
                                  <strong className="live-next-name">
                                    {nextActivePatient.name}
                                  </strong>
                                  <DailyCaseBadge number={nextActivePatient.dailyCaseNumber} />
                                  <span
                                    className={`live-next-status-pill ${nextActivePatient.arrivedAt ? 'is-arrived' : 'is-pending'}`}
                                  >
                                    {nextActivePatient.arrivedAt
                                      ? `بالصالة منذ ${elapsedMinutesSince(nextActivePatient.arrivedAt)} د`
                                      : 'لم يصل بعد'}
                                  </span>
                                </div>
                                <div className="live-next-row-sub">
                                  <span className="live-next-time-pill">
                                    <Clock size={11} aria-hidden="true" />
                                    <span>{slotDisplay(nextActivePatient)}</span>
                                  </span>
                                  <span className="live-next-service">
                                    {nextActivePatient.serviceTitle}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="live-next-actions">
                              {!nextActivePatient.arrivedAt && (
                                <button
                                  type="button"
                                  className="btn-live-next-checkin"
                                  disabled={busyActionRef === nextActivePatient.reference}
                                  onClick={() => void handleCheckIn(nextActivePatient)}
                                  title="تسجيل وصول هذه الحالة لصالة الانتظار"
                                >
                                  <UserCheck size={13} aria-hidden="true" />
                                  <span>وصل الصالة</span>
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn-live-advance-next"
                                disabled={busyActionRef === nextActivePatient.reference}
                                onClick={() => void handleStartSession(nextActivePatient)}
                                title="بدء كشف هذه الحالة لتدخل غرفة الكشف وتشغيل العداد الآن"
                              >
                                <Play size={12} aria-hidden="true" />
                                <span>بدء كشفها الآن</span>
                                <ArrowLeft size={12} aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                {/* Celebratory Banner when all confirmed cases are done - ONLY on Today */}
                {isTodayAgenda &&
                  !currentActivePatient &&
                  confirmedAppointments.length === 0 &&
                  completedAppointments.length > 0 && (
                    <div className="live-all-done-banner">
                      <div className="lcad-left">
                        <div className="lcad-icon-wrap">
                          <CheckCircle2 size={24} />
                        </div>
                        <div className="lcad-text">
                          <strong>
                            اكتملت جميع كشوفات اليوم بنجاح ({completedAppointments.length} حالات
                            مكتملة)
                          </strong>
                          <p>
                            {todayTimeMetrics.avgDurationMins !== null
                              ? `تم تسجيل كافة الزيارات بمتوسط ${todayTimeMetrics.avgDurationMins} دقيقة للكشف وتحديث التحليلات بالكامل.`
                              : 'تم تسجيل كافة الزيارات وتحديث التحليلات وحسابات اليوم بالكامل.'}
                          </p>
                        </div>
                      </div>
                      {isDirector ? (
                        <Link to="/admin/dashboard" className="lcad-analytics-btn">
                          <span>عرض إحصائيات وأرباح اليوم</span>
                          <ChevronLeft size={15} />
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setEodReportOpen(true)}
                          className="lcad-analytics-btn"
                        >
                          <span>عرض تقرير نهاية اليوم</span>
                          <ChevronLeft size={15} />
                        </button>
                      )}
                    </div>
                  )}

                {/* Today Agenda / Cases Queue Panel (Matching Awaiting Outcome Queue UI/UX PRO MAX) */}
                {agendaAppointments.length > 0 &&
                  (() => {
                    const baseCards = agendaQuery.data.appointments.filter((a) => {
                      if (['expired', 'cancelled', 'rejected'].includes(a.status)) return false;
                      // Only exclude from the list below while actively inside the live consultation room.
                      // Before any session starts, Patient #1 stays visible in Today's list so numbering begins at #1.
                      if (
                        isTodayAgenda &&
                        isSessionRunning &&
                        currentActivePatient &&
                        a.reference === currentActivePatient.reference
                      ) {
                        return false;
                      }
                      if (isTodayAgenda) {
                        if (lobbyFilter === 'waiting')
                          return (
                            a.status === 'confirmed' && Boolean(a.arrivedAt && !a.sessionStartedAt)
                          );
                        if (lobbyFilter === 'booked')
                          return a.status === 'confirmed' && !a.arrivedAt && !a.sessionStartedAt;
                        if (lobbyFilter === 'completed') return a.status === 'completed';
                      }
                      return true;
                    });

                    // Order Today cards: Waiting in Lobby (normal -> postponed) -> Booked not arrived (normal -> postponed) -> Completed/No-Show
                    const visibleAgendaCards = isTodayAgenda
                      ? [...baseCards].sort((x, y) => {
                          const rank = (item: typeof x) => {
                            if (item.status === 'confirmed' && item.arrivedAt) return 0;
                            if (item.status === 'confirmed') return 1;
                            if (item.status === 'completed') return 2;
                            return 3;
                          };
                          const rDiff = rank(x) - rank(y);
                          if (rDiff !== 0) return rDiff;
                          const xSkip = isPatientPostponed(x) ? 1 : 0;
                          const ySkip = isPatientPostponed(y) ? 1 : 0;
                          if (xSkip !== ySkip) return xSkip - ySkip;
                          if (xSkip && ySkip) {
                            const xOrder = x.queueSortKey ?? x.queueOrder ?? 0;
                            const yOrder = y.queueSortKey ?? y.queueOrder ?? 0;
                            if (xOrder !== yOrder) return xOrder - yOrder;
                          }
                          if (rank(x) === 0 && x.arrivedAt && y.arrivedAt) {
                            const xOrder =
                              x.queueSortKey ?? x.queueOrder ?? new Date(x.arrivedAt).getTime();
                            const yOrder =
                              y.queueSortKey ?? y.queueOrder ?? new Date(y.arrivedAt).getTime();
                            return xOrder - yOrder;
                          }
                          return x.time.localeCompare(y.time);
                        })
                      : baseCards;

                    const totalValid = agendaAppointments.filter(
                      (a) => !['expired', 'cancelled', 'rejected'].includes(a.status),
                    ).length;

                    return (
                      <section
                        className="today-agenda-panel"
                        aria-labelledby="today-agenda-heading"
                      >
                        {/* Top Accent Gradient Line */}
                        <div className="today-agenda-accent-line" />

                        {/* Header Tier */}
                        <header className="today-agenda-header">
                          <div className="today-agenda-header-main">
                            <div className="today-agenda-icon-box" aria-hidden="true">
                              <Users size={22} />
                            </div>
                            <div className="today-agenda-titles">
                              <div className="today-agenda-title-row">
                                <h2 id="today-agenda-heading">
                                  {isTodayAgenda
                                    ? 'قائمة حالات اليوم'
                                    : `جدول مواعيد (${dateLabel(agendaDate, { day: 'numeric', month: 'short' })})`}
                                </h2>
                                <span className="today-agenda-pulse-badge">
                                  <span className="today-agenda-pulse-dot" />
                                  <span>
                                    {totalValid} {isTodayAgenda ? 'حالة مسجلة اليوم' : 'موعد مسجل'}
                                  </span>
                                </span>
                              </div>
                              <p className="today-agenda-desc">
                                {isTodayAgenda
                                  ? 'متابعة تسجيل وصول المرضى لصالة الانتظار، إدارة أسبقية الدخول لغرفة الكشف، وتحرير الروشتات والتفاصيل فوراً.'
                                  : 'استعراض مواعيد اليوم المحدد، التفاصيل والروشتات والتحضير للعيادة.'}
                              </p>
                            </div>
                          </div>
                        </header>

                        {/* Filter Tabs Tier */}
                        {isTodayAgenda && (
                          <div className="awaiting-filter-tabs-bar">
                            <div
                              className="awaiting-tabs-group"
                              role="tablist"
                              aria-label="تصفية طابور اليوم"
                            >
                              {[
                                {
                                  key: 'all' as const,
                                  label: 'الكل',
                                  icon: CalendarDays,
                                  count: totalValid,
                                },
                                {
                                  key: 'waiting' as const,
                                  label: 'في الصالة الآن',
                                  icon: UserCheck,
                                  count: waitingPatients.length,
                                },
                                {
                                  key: 'booked' as const,
                                  label: 'لم يصلوا بعد',
                                  icon: Clock,
                                  count: notArrivedPatients.length,
                                },
                                {
                                  key: 'completed' as const,
                                  label: 'مكتملة',
                                  icon: CheckCircle2,
                                  count: completedAppointments.length,
                                },
                              ].map((f) => {
                                const TabIcon = f.icon;
                                return (
                                  <button
                                    key={f.key}
                                    type="button"
                                    role="tab"
                                    aria-selected={lobbyFilter === f.key}
                                    className={`awaiting-tab-pill ${lobbyFilter === f.key ? 'is-active' : ''}`}
                                    onClick={() => setLobbyFilter(f.key)}
                                  >
                                    <TabIcon size={13} aria-hidden="true" />
                                    <span>{f.label}</span>
                                    <span className="tab-pill-count">{f.count}</span>
                                  </button>
                                );
                              })}
                            </div>

                            <div className="awaiting-view-stat">
                              <span>
                                عرض {visibleAgendaCards.length} من أصل {totalValid} حالة
                              </span>
                            </div>
                          </div>
                        )}

                        {/* Cards List or Empty State */}
                        {visibleAgendaCards.length === 0 ? (
                          <div className="today-agenda-empty-tab">
                            <CheckCircle2 size={24} color="#059669" />
                            <p>لا توجد حالات في هذا التبويب حالياً.</p>
                          </div>
                        ) : (
                          <ul className="today-agenda-cards-list" role="list">
                            {visibleAgendaCards.map((a) => {
                              const isCurrentRoom =
                                isTodayAgenda && Boolean(a.sessionStartedAt && !a.sessionEndedAt);
                              const isWaitingInLobby =
                                isTodayAgenda &&
                                a.status === 'confirmed' &&
                                Boolean(a.arrivedAt && !a.sessionStartedAt);
                              const waitingIdx = isWaitingInLobby
                                ? waitingPatients.findIndex((w) => w.reference === a.reference)
                                : -1;
                              const initial = a.name.trim().slice(0, 1) || 'م';

                              return (
                                <li
                                  key={a.reference}
                                  className={`today-agenda-card-item ${selected === a.reference ? 'is-selected' : ''} ${isCurrentRoom ? 'is-live-in-room' : ''} ${isWaitingInLobby ? 'is-waiting-lobby' : ''}`}
                                >
                                  <div className="today-agenda-card-grid">
                                    {/* Col 1: Patient Identity */}
                                    <div className="today-agenda-patient-cell">
                                      <div className="today-agenda-avatar-box" aria-hidden="true">
                                        <span>{initial}</span>
                                      </div>
                                      <div className="today-agenda-patient-info">
                                        <div className="today-agenda-name-row">
                                          <strong className="today-agenda-patient-name">
                                            {a.name}
                                          </strong>
                                          {a.fileNumber && (
                                            <span className="today-tag-file">
                                              ملف <bdi dir="ltr">#{a.fileNumber}</bdi>
                                            </span>
                                          )}
                                          {typeof a.patientCreditBalance === 'number' && a.patientCreditBalance > 0 && (
                              <span
                                className="appointment-meta-chip"
                                style={{
                                  background: '#e7f3ea',
                                  color: '#14442a',
                                  borderColor: '#b7d7c2',
                                  fontWeight: 800,
                                }}
                              >
                                له رصيد: {formatPrice(a.patientCreditBalance)}
                              </span>
                            )}
                            {typeof a.age === 'number' && a.age > 0 && (
                                            <span className="today-tag-age">السن: {a.age}</span>
                                          )}
                                          <span
                                            className={`today-tag-source ${a.bookingSource === 'admin' ? 'is-admin' : 'is-web'}`}
                                          >
                                            {a.bookingSource === 'admin'
                                              ? 'تسجيل إداري'
                                              : 'حجز من الموقع'}
                                          </span>
                                          {a.serviceId === 'followup' && (
                                            <span className="today-tag-followup">إعادة</span>
                                          )}
                                          {isPatientPostponed(a) && a.status === 'confirmed' && (
                                            <span className="today-tag-postponed">
                                              <Clock size={11} aria-hidden="true" />
                                              <span>مؤجل لآخر الدور</span>
                                            </span>
                                          )}
                                        </div>
                                        <div className="today-agenda-sub-row">
                                          <span className="today-agenda-service-title">
                                            {a.serviceTitle}
                                          </span>
                                          <a
                                            href={whatsappUrl(
                                              a.whatsapp || a.phone,
                                              `أهلاً بحضرتك ${a.name}، معك مركز المستقبل للتغذية بخصوص موعد ${a.serviceTitle} ${agendaDate === todayStr ? 'اليوم' : 'يوم ' + dateLabel(agendaDate)} (${a.isQueueOnly ? slotDisplay(a) : `الساعة ${timeLabel(a.time)}`}).`,
                                            )}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="today-agenda-wa-link"
                                            title="مراسلة عبر واتساب مباشرة"
                                          >
                                            <WhatsAppIcon size={13} color="#15803d" />
                                            <span>واتساب</span>
                                          </a>
                                        </div>
                                      </div>
                                    </div>

                                    {/* Col 2: Timing & Queue Status (Matching AwaitingOutcomeQueue) */}
                                    <div className="awaiting-timing-cell">
                                      <div className="awaiting-time-badges">
                                        <DailyCaseBadge number={a.dailyCaseNumber} />
                                        <span className="awaiting-badge-time">
                                          <Clock size={13} />
                                          <span>{slotDisplay(a)}</span>
                                        </span>
                                        <span className="awaiting-badge-date">
                                          <Calendar size={13} />
                                          <span>
                                            {agendaDate === todayStr
                                              ? 'اليوم'
                                              : dateLabel(agendaDate, {
                                                  weekday: 'short',
                                                  day: 'numeric',
                                                })}
                                          </span>
                                        </span>
                                      </div>

                                      <div className="awaiting-urgency-row">
                                        {a.status === 'completed' ? (
                                          <span className="awaiting-urgency-chip is-completed">
                                            <CheckCircle2 size={13} />
                                            <span>
                                              حضر وتم الكشف
                                              {a.actualDurationMinutes
                                                ? ` (${a.actualDurationMinutes} د)`
                                                : ''}
                                            </span>
                                          </span>
                                        ) : isWaitingInLobby ? (
                                          <span className="awaiting-urgency-chip is-waiting">
                                            <UserCheck size={13} />
                                            <span>
                                              دور #{waitingIdx + 1} بالصالة
                                              {a.arrivedAt
                                                ? ` (${elapsedMinutesSince(a.arrivedAt)} د)`
                                                : ''}
                                            </span>
                                          </span>
                                        ) : isCurrentRoom ? (
                                          <span className="awaiting-urgency-chip is-inroom">
                                            <span className="chip-dot-green" />
                                            <span>داخل الكشف الآن</span>
                                          </span>
                                        ) : isTodayAgenda && a.status === 'confirmed' ? (
                                          <span className="awaiting-urgency-chip is-unarrived">
                                            <Clock size={12} />
                                            <span>بانتظار الوصول</span>
                                          </span>
                                        ) : (
                                          <span className="awaiting-urgency-chip is-past">
                                            <span>
                                              {agendaDate > todayStr ? 'موعد قادم' : 'موعد سابق'}
                                            </span>
                                          </span>
                                        )}
                                      </div>

                                      {a.waitingPrediction &&
                                        a.status === 'confirmed' &&
                                        !isCurrentRoom &&
                                        !isWaitingInLobby && (
                                          <div className="today-waiting-subtext">
                                            <span>
                                              {a.waitingPrediction.awaitingDoctor
                                                ? `ميعاده ${a.waitingPrediction.estimatedStartTime} · الحساب يبدأ عند «الدكتورة وصلت»`
                                                : `متوقع الدخول: ~ ${a.waitingPrediction.estimatedStartTime}`}
                                            </span>
                                          </div>
                                        )}
                                    </div>

                                    {/* Col 3: Actions Cell */}
                                    <div className="today-agenda-actions-cell">
                                      <div className="today-agenda-actions-group">
                                        {a.status === 'confirmed' && (
                                          <>
                                            {isTodayAgenda ? (
                                              isCurrentRoom ? (
                                                <div className="today-active-room-indicator">
                                                  <span className="live-pulse-dot-green" />
                                                  <span>داخل غرفة الكشف</span>
                                                </div>
                                              ) : !a.arrivedAt ? (
                                                <>
                                                  <button
                                                    type="button"
                                                    className="btn-today-agenda-action is-checkin"
                                                    disabled={busyActionRef === a.reference}
                                                    onClick={() => void handleCheckIn(a)}
                                                    title="تسجيل وصول المريض لصالة الانتظار"
                                                  >
                                                    <UserCheck size={14} aria-hidden="true" />
                                                    <span>وصل العيادة</span>
                                                  </button>
                                                  <button
                                                    type="button"
                                                    className="btn-today-agenda-action is-start-secondary"
                                                    disabled={busyActionRef === a.reference}
                                                    onClick={() => void handleStartSession(a)}
                                                    title="دخول المريض غرفة الكشف وتشغيل العداد الآن"
                                                  >
                                                    <Play size={13} aria-hidden="true" />
                                                    <span>بدء الكشف</span>
                                                  </button>
                                                  <button
                                                    type="button"
                                                    className="btn-today-agenda-action is-skip"
                                                    disabled={busyActionRef === a.reference}
                                                    onClick={() => setSkipModalPatient(a)}
                                                    title="تخطي أو تأجيل المريض"
                                                  >
                                                    <FastForward size={13} aria-hidden="true" />
                                                    <span>تخطي</span>
                                                  </button>
                                                </>
                                              ) : (
                                                <>
                                                  <button
                                                    type="button"
                                                    className="btn-today-agenda-action is-start-now"
                                                    disabled={busyActionRef === a.reference}
                                                    onClick={() => void handleStartSession(a)}
                                                    title="دخول المريض غرفة الكشف وتشغيل العداد الآن"
                                                  >
                                                    <Play size={14} aria-hidden="true" />
                                                    <span>بدء الكشف الآن</span>
                                                  </button>
                                                  {waitingPatients.length > 1 && (
                                                    <div
                                                      className="today-agenda-reorder-group"
                                                      title="ترتيب الدور بالصالة"
                                                    >
                                                      <button
                                                        type="button"
                                                        className="btn-today-agenda-reorder"
                                                        disabled={
                                                          busyActionRef === a.reference ||
                                                          waitingIdx <= 0
                                                        }
                                                        onClick={() =>
                                                          void handleMoveWaiting(a.reference, 'up')
                                                        }
                                                        title="تقديم خطوة في دور الصالة"
                                                        aria-label="تقديم في الدور"
                                                      >
                                                        <ArrowUp size={13} aria-hidden="true" />
                                                      </button>
                                                      <button
                                                        type="button"
                                                        className="btn-today-agenda-reorder"
                                                        disabled={
                                                          busyActionRef === a.reference ||
                                                          waitingIdx === -1 ||
                                                          waitingIdx >= waitingPatients.length - 1
                                                        }
                                                        onClick={() =>
                                                          void handleMoveWaiting(
                                                            a.reference,
                                                            'down',
                                                          )
                                                        }
                                                        title="تأخير خطوة في دور الصالة"
                                                        aria-label="تأخير في الدور"
                                                      >
                                                        <ArrowDown size={13} aria-hidden="true" />
                                                      </button>
                                                    </div>
                                                  )}
                                                  <button
                                                    type="button"
                                                    className="btn-today-agenda-action is-undo"
                                                    disabled={busyActionRef === a.reference}
                                                    onClick={() => void handleUndoCheckIn(a)}
                                                    title="تراجع عن تسجيل الوصول"
                                                  >
                                                    <Undo2 size={13} aria-hidden="true" />
                                                    <span>تراجع</span>
                                                  </button>
                                                  <button
                                                    type="button"
                                                    className="btn-today-agenda-action is-skip"
                                                    disabled={busyActionRef === a.reference}
                                                    onClick={() => setSkipModalPatient(a)}
                                                    title="تخطي أو تأجيل المريض"
                                                  >
                                                    <FastForward size={13} aria-hidden="true" />
                                                    <span>تخطي</span>
                                                  </button>
                                                </>
                                              )
                                            ) : null}
                                          </>
                                        )}

                                        {['confirmed', 'completed'].includes(a.status) && (
                                          <button
                                            type="button"
                                            className="btn-today-agenda-action is-rx"
                                            onClick={() =>
                                              setPrescriptionPatient({
                                                name: a.name,
                                                phone: a.whatsapp || a.phone,
                                              })
                                            }
                                            title="تحرير روشتة الدايت والنظام الغذائي للمريض"
                                          >
                                            <Printer size={13} aria-hidden="true" />
                                            <span>روشتة دايت</span>
                                          </button>
                                        )}

                                        <button
                                          type="button"
                                          className="btn-today-agenda-action is-details"
                                          onClick={() => setSelected(a.reference)}
                                          title="عرض كافة تفاصيل الحجز"
                                        >
                                          <span>تفاصيل الموعد</span>
                                          <ChevronLeft size={14} aria-hidden="true" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </section>
                    );
                  })()}
              </>
            )}
          </>
        )}
      </section>

      {/* Older confirmed visits still waiting for an outcome: important, but after today's schedule. */}
      {awaitingQuery.data && (
        <AwaitingOutcomeQueue
          appointments={awaitingQuery.data.appointments}
          total={awaitingQuery.data.total}
          onOpen={setSelected}
        />
      )}

      <DailyRemindersModal
        open={remindersOpen}
        onClose={() => setRemindersOpen(false)}
        appointments={todayAppointments}
        todayStr={todayStr}
      />

      <section className="admin-appointment-tools" aria-label="البحث في قائمة المواعيد">
        <form
          className="admin-appointment-search"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            setDebounced(search);
            setPage(1);
            revealResults();
          }}
        >
          <div className="admin-search-box">
            <Search size={16} className="search-icon-svg" />
            <input
              ref={searchInputRef}
              enterKeyHint="search"
              aria-label="البحث عن موعد"
              placeholder="اسم المريض، الهاتف، رقم الملف أو الحجز"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="admin-search-field"
            />
            {search && (
              <button
                type="button"
                className="search-clear-icon"
                onClick={() => {
                  setSearch('');
                  setDebounced('');
                  setPage(1);
                }}
                aria-label="مسح البحث"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <Button type="submit" kind="outline" icon={false}>
            بحث
          </Button>
        </form>
      </section>

      <div className={'booking-console-grid ' + (current ? 'has-detail' : '')}>
        {/* قائمة المواعيد: same visual language as "today" and "awaiting outcome" (header, tabs, cards) */}
        <section
          className="awaiting-outcome-panel appointments-list-panel"
          aria-labelledby="appointments-list-heading"
        >
          <div className="awaiting-panel-accent-line is-brand" />

          <header className="awaiting-panel-header">
            <div className="awaiting-header-main">
              <div className="awaiting-icon-container">
                <CalendarDays size={22} />
              </div>
              <div className="awaiting-header-titles">
                <div className="awaiting-title-row">
                  <h2
                    id="appointments-list-heading"
                    className="admin-appointment-results"
                    ref={results}
                    tabIndex={-1}
                  >
                    قائمة المواعيد
                  </h2>
                  <span className="awaiting-pulse-badge is-neutral">
                    <span>{appointmentsQuery.data?.total ?? 0} موعد</span>
                  </span>
                </div>
                <p className="awaiting-header-desc">
                  كل الحجوزات من الموقع والعيادة في مكان واحد. صفّي بالحالة أو التاريخ أو الخدمة،
                  وافتحي أي موعد لمراجعته.
                </p>
              </div>
            </div>
            <div className="awaiting-header-tools">
              <button
                type="button"
                className="btn-awaiting-collapse"
                onClick={() => setRemindersOpen(true)}
                disabled={todayAppointments.length === 0}
                title="إرسال تذكيرات واتساب لمرضى اليوم"
              >
                <WhatsAppIcon size={15} />
                <span>تذكيرات مواعيد اليوم</span>
              </button>
            </div>
          </header>

          {/* Status tabs */}
          <div className="awaiting-filter-tabs-bar">
            <div
              className="awaiting-tabs-group appointments-list-tabs"
              role="tablist"
              aria-label="تصفية حالة الحجز"
            >
              {[
                {
                  key: '',
                  label: 'كل المواعيد',
                  icon: CalendarDays,
                  count: counts?.total ?? appointmentsQuery.data?.total ?? 0,
                },
                {
                  key: 'today',
                  label: 'مواعيد اليوم',
                  icon: Activity,
                  count:
                    counts?.todayTotal ??
                    counts?.confirmedToday ??
                    agendaQuery.data?.appointments.length ??
                    0,
                },
                {
                  key: 'pending',
                  label: 'طلبات جديدة',
                  icon: Clock,
                  count: counts?.pending ?? 0,
                  isAlert: Boolean(counts?.pending && counts.pending > 0),
                },
                {
                  key: 'confirmed',
                  label: 'مواعيد مؤكدة',
                  icon: CheckCircle2,
                  count: counts?.confirmedTotal ?? 0,
                },
                {
                  key: 'completed',
                  label: 'مكتملة',
                  icon: Check,
                  count: counts?.completedTotal ?? 0,
                },
                ...(counts?.changes || changes
                  ? [
                      {
                        key: 'changes',
                        label: 'طلبات التغيير',
                        icon: RefreshCw,
                        count: counts?.changes ?? 0,
                        isAlert: Boolean(counts?.changes && counts.changes > 0),
                      },
                    ]
                  : []),
              ].map((tab) => {
                const isTodayTab = tab.key === 'today';
                const isChangesTab = tab.key === 'changes';
                const isActive = isTodayTab
                  ? date === todayStr && !changes
                  : isChangesTab
                    ? changes
                    : !isTodayTab &&
                      !isChangesTab &&
                      status === tab.key &&
                      date !== todayStr &&
                      !changes;
                const IconComp = tab.icon;

                return (
                  <button
                    type="button"
                    key={tab.key}
                    role="tab"
                    aria-selected={isActive}
                    className={`awaiting-tab-pill ${isActive ? 'is-active' : ''}`}
                    onClick={() => {
                      if (isTodayTab) {
                        setDate(todayStr);
                        setStatus('');
                        setChanges(false);
                        setPage(1);
                      } else if (isChangesTab) {
                        setChanges(true);
                        setStatus('');
                        if (date === todayStr) setDate('');
                        setPage(1);
                      } else {
                        if (date === todayStr) setDate('');
                        setStatus(tab.key);
                        setChanges(false);
                        setPage(1);
                      }
                    }}
                  >
                    <IconComp size={13} />
                    <span>{tab.label}</span>
                    {typeof tab.count === 'number' && (
                      <span className={`tab-pill-count ${tab.isAlert ? 'is-alert' : ''}`}>
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="awaiting-view-stat">
              <span>
                {appointmentsQuery.data?.appointments.length
                  ? `عرض ${appointmentsQuery.data.appointments.length} من أصل ${appointmentsQuery.data.total} موعد`
                  : ''}
              </span>
            </div>
          </div>

          <div className="appointments-list-filters">
            {/* Modern Filter & Search Controls */}
            <div className="admin-filters-bar-modern">
              <div className="admin-filter-chip-group">
                <div
                  className="filter-chip-select"
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest('.custom-datepicker-popup')) return;
                    const btn = e.currentTarget.querySelector<HTMLButtonElement>(
                      '.custom-datepicker-trigger',
                    );
                    if (btn && e.target !== btn && !btn.contains(e.target as Node)) {
                      btn.click();
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <span className="chip-label">التاريخ:</span>
                  <DatePicker
                    value={date}
                    onChange={(d) => {
                      setDate(d);
                      setPage(1);
                    }}
                  />
                </div>

                {/* Custom High-End Service Filter Dropdown */}
                <div className="admin-custom-dropdown align-end" ref={serviceDropdownRef}>
                  <button
                    type="button"
                    className={`admin-dropdown-trigger ${serviceDropdownOpen ? 'is-open' : ''} ${service ? 'has-value' : ''}`}
                    onClick={() => {
                      setServiceDropdownOpen(!serviceDropdownOpen);
                      setStatusDropdownOpen(false);
                    }}
                    aria-expanded={serviceDropdownOpen}
                    title={
                      service
                        ? services.data?.services.find((s) => s.id === service)?.title ||
                          'خدمة محددة'
                        : 'كل الخدمات الطبية'
                    }
                  >
                    <Stethoscope size={15} className="dropdown-trigger-icon" />
                    <span className="dropdown-trigger-label">
                      {service
                        ? services.data?.services.find((s) => s.id === service)?.title ||
                          'خدمة محددة'
                        : 'كل الخدمات الطبية'}
                    </span>
                    <ChevronDown
                      size={14}
                      className={`dropdown-chevron ${serviceDropdownOpen ? 'is-rotated' : ''}`}
                    />
                  </button>

                  {serviceDropdownOpen && (
                    <div className="dropdown-menu-popover" role="menu">
                      <div className="dropdown-popover-header">
                        <span>تصفية حسب الخدمة الطبية</span>
                        {service && (
                          <button
                            type="button"
                            className="popover-clear-btn"
                            onClick={() => {
                              setService('');
                              setPage(1);
                              setServiceDropdownOpen(false);
                            }}
                          >
                            عرض الكل
                          </button>
                        )}
                      </div>
                      <div className="dropdown-options-list">
                        <button
                          type="button"
                          className={`dropdown-option-item ${!service ? 'is-selected' : ''}`}
                          onClick={() => {
                            setService('');
                            setPage(1);
                            setServiceDropdownOpen(false);
                          }}
                        >
                          <span className="option-title-text">كل الخدمات الطبية</span>
                          {!service && <Check size={14} className="option-check-icon" />}
                        </button>

                        {services.data?.services.map((s) => {
                          const isChosen = service === s.id;
                          return (
                            <button
                              type="button"
                              key={s.id}
                              className={`dropdown-option-item ${isChosen ? 'is-selected' : ''}`}
                              onClick={() => {
                                setService(s.id);
                                setPage(1);
                                setServiceDropdownOpen(false);
                              }}
                            >
                              <div className="option-details-wrap">
                                <span className="option-title-text">{s.title}</span>
                                <div className="option-meta-tags">
                                  <span className="option-meta-pill">{s.duration} دقيقة</span>
                                  <span className="option-price-pill">{s.price} ج.م</span>
                                </div>
                              </div>
                              {isChosen && <Check size={14} className="option-check-icon" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Custom High-End Status Filter Dropdown */}
                <div className="admin-custom-dropdown align-end" ref={statusDropdownRef}>
                  <button
                    type="button"
                    className={`admin-dropdown-trigger ${statusDropdownOpen ? 'is-open' : ''} ${status ? 'has-value' : ''}`}
                    onClick={() => {
                      setStatusDropdownOpen(!statusDropdownOpen);
                      setServiceDropdownOpen(false);
                    }}
                    aria-expanded={statusDropdownOpen}
                  >
                    <span
                      className="dropdown-status-dot"
                      style={{
                        backgroundColor:
                          STATUS_OPTIONS.find((opt) => opt.key === status)?.dotColor || '#94a3b8',
                      }}
                    />
                    <span className="dropdown-trigger-label">
                      {STATUS_OPTIONS.find((opt) => opt.key === status)?.label || 'كل الحالات'}
                    </span>
                    <ChevronDown
                      size={14}
                      className={`dropdown-chevron ${statusDropdownOpen ? 'is-rotated' : ''}`}
                    />
                  </button>

                  {statusDropdownOpen && (
                    <div className="dropdown-menu-popover" role="menu">
                      <div className="dropdown-popover-header">
                        <span>تصفية حسب حالة الحجز</span>
                        {status && (
                          <button
                            type="button"
                            className="popover-clear-btn"
                            onClick={() => {
                              setStatus('');
                              setChanges(false);
                              setPage(1);
                              setStatusDropdownOpen(false);
                            }}
                          >
                            عرض الكل
                          </button>
                        )}
                      </div>
                      <div className="dropdown-options-list">
                        {STATUS_OPTIONS.map((opt) => {
                          const isChosen = status === opt.key;
                          return (
                            <button
                              type="button"
                              key={opt.key}
                              className={`dropdown-option-item ${isChosen ? 'is-selected' : ''}`}
                              onClick={() => {
                                setStatus(opt.key);
                                setChanges(false);
                                setPage(1);
                                setStatusDropdownOpen(false);
                              }}
                            >
                              <div className="option-status-row">
                                <span
                                  className="option-status-circle"
                                  style={{ backgroundColor: opt.dotColor }}
                                />
                                <div>
                                  <span className="option-title-text">{opt.label}</span>
                                  {opt.subLabel && (
                                    <small className="option-subtext">{opt.subLabel}</small>
                                  )}
                                </div>
                              </div>
                              {isChosen && <Check size={14} className="option-check-icon" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {(date || service || status || search || changes) && (
                  <button
                    type="button"
                    className="admin-reset-pills-btn"
                    onClick={() => {
                      setDate('');
                      setService('');
                      setStatus('');
                      setSearch('');
                      setChanges(false);
                      setPage(1);
                    }}
                  >
                    <RotateCcw size={13} />
                    <span>مسح الفلاتر</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {appointmentsQuery.isPending ? (
            <Loading />
          ) : appointmentsQuery.error ? (
            <ErrorState
              message={appointmentsQuery.error.message}
              onRetry={() => void appointmentsQuery.refetch()}
            />
          ) : !appointmentsQuery.data?.appointments.length ? (
            <div className="awaiting-empty-tab">
              <CalendarDays size={24} />
              <p>لا توجد مواعيد بهذا الاختيار. جرّبي تغيير الفلاتر أو مسحها.</p>
            </div>
          ) : (
            <ul
              className="awaiting-cards-list"
              role="list"
              onTouchStart={() => {
                if (document.activeElement === searchInputRef.current) {
                  searchInputRef.current?.blur();
                }
              }}
            >
              {appointmentsQuery.data.appointments.map((a) => {
                const isOpen = selected === a.reference;
                const isToday = a.date === todayStr;
                return (
                  <li
                    key={a.reference}
                    className={`awaiting-card-item ${isOpen ? 'is-selected' : ''} ${a.status === 'pending' ? 'is-pending' : ''}`}
                  >
                    <div className="awaiting-card-grid">
                      {/* Patient */}
                      <div className="awaiting-patient-cell">
                        <div className="awaiting-avatar-box" aria-hidden="true">
                          <span>{a.name.trim().slice(0, 1)}</span>
                        </div>
                        <div className="awaiting-patient-info">
                          <div className="awaiting-patient-name-row">
                            <strong className="awaiting-patient-name">{a.name}</strong>
                            {a.fileNumber ? (
                              <span className="awaiting-file-tag">
                                ملف <bdi dir="ltr">#{a.fileNumber}</bdi>
                              </span>
                            ) : null}
                          </div>
                          <div className="awaiting-patient-sub-row">
                            <span className="awaiting-service-name">
                              {a.subscriptionId && a.serviceId !== 'monthly'
                                ? `تكملة ${a.subscriptionTitle || 'باقة المتابعة الشهرية'}`
                                : a.serviceTitle}
                            </span>
                            <a
                              href={whatsappUrl(
                                a.whatsapp || a.phone,
                                `أهلاً بحضرتك ${a.name}، معك عيادة د. رنا ياسر الشوري بخصوص موعد ${a.serviceTitle} يوم ${dateLabel(a.date)} (${a.isQueueOnly ? slotDisplay(a) : `الساعة ${timeLabel(a.time)}`}) في مركز المستقبل للتغذية.`,
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="awaiting-wa-link"
                              title="مراسلة المريض على واتساب"
                            >
                              <WhatsAppIcon size={13} color="#15803d" />
                              <span>واتساب</span>
                            </a>
                          </div>
                          <div className="appointment-meta-row">
                            <span
                              className={`appointment-meta-chip ${a.bookingSource === 'admin' ? 'is-clinic' : 'is-web'}`}
                            >
                              {a.bookingSource === 'admin'
                                ? a.recordedByName
                                  ? `سجّلته العيادة (${a.recordedByName})`
                                  : 'سجّلته العيادة'
                                : 'من الموقع'}
                            </span>
                            {!a.userId && <span className="appointment-meta-chip">بدون حساب</span>}
                            {a.subscriptionId ? (
                              <span className="appointment-meta-chip is-subscription">
                                ضمن الاشتراك
                                {a.subscriptionSessionNumber
                                  ? ` · جلسة ${a.subscriptionSessionNumber}`
                                  : ''}
                              </span>
                            ) : a.lastVisit?.activeSubscription ? (
                              <span className="appointment-meta-chip is-subscription">
                                اشتراك نشط · متبقي{' '}
                                {a.lastVisit.activeSubscription.remainingSessions}/
                                {a.lastVisit.activeSubscription.sessionsTotal}
                              </span>
                            ) : null}
                            {typeof a.patientCreditBalance === 'number' && a.patientCreditBalance > 0 && (
                              <span
                                className="appointment-meta-chip"
                                style={{
                                  background: '#e7f3ea',
                                  color: '#14442a',
                                  borderColor: '#b7d7c2',
                                  fontWeight: 800,
                                }}
                              >
                                له رصيد: {formatPrice(a.patientCreditBalance)}
                              </span>
                            )}
                            {typeof a.age === 'number' && a.age > 0 && (
                              <span className="appointment-meta-chip">{a.age} سنة</span>
                            )}
                            {a.lastVisit && (
                              <span
                                className={`appointment-meta-chip is-visit-${a.lastVisit.statusBadge}`}
                                title={
                                  a.lastVisit.hasPreviousVisit
                                    ? `آخر زيارة مسجلة: ${a.lastVisit.lastDate} (${a.lastVisit.serviceTitle || ''})`
                                    : 'لم يُسجل له كشف سابق'
                                }
                              >
                                {a.lastVisit.hasPreviousVisit
                                  ? `آخر كشف ${a.lastVisit.history?.[0]?.humanRelative || a.lastVisit.lastDate}`
                                  : 'أول زيارة'}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Timing + status */}
                      <div className="awaiting-timing-cell">
                        <div className="awaiting-time-badges">
                          <DailyCaseBadge number={a.dailyCaseNumber} />
                          <span className="awaiting-badge-time">
                            <Clock size={13} />
                            <span>{slotDisplay(a)}</span>
                          </span>
                          <span className="awaiting-badge-date">
                            <Calendar size={13} />
                            <span>
                              {dateLabel(a.date, {
                                weekday: 'short',
                                day: 'numeric',
                                month: 'short',
                              })}
                            </span>
                          </span>
                        </div>
                        <div className="awaiting-urgency-row">
                          <StatusBadge status={a.status} />
                          <span
                            className={`awaiting-urgency-chip ${isToday ? 'is-today' : 'is-past'}`}
                          >
                            {isToday && <span className="chip-dot" />}
                            <span>{relativeDateLabel(a.date)}</span>
                          </span>
                          {a.reschedule && (
                            <span className="reschedule-alert-chip">
                              <RefreshCw size={11} />
                              طلب تغيير وقت
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="awaiting-actions-cell">
                        <div className="awaiting-normal-buttons">
                          <button
                            type="button"
                            className={`btn-outcome-action ${a.status === 'pending' ? 'is-present' : 'is-details'}`}
                            onClick={() => setSelected(a.reference)}
                            aria-pressed={isOpen}
                            title="عرض تفاصيل الموعد واتخاذ القرار"
                          >
                            {a.status === 'pending' ? (
                              <CheckCircle2 size={15} />
                            ) : (
                              <Zap size={14} />
                            )}
                            <span>
                              {a.status === 'pending'
                                ? 'راجعي الطلب'
                                : isOpen
                                  ? 'مفتوح'
                                  : 'التفاصيل'}
                            </span>
                            <ChevronLeft size={13} className="details-chevron" />
                          </button>
                          <button
                            type="button"
                            className="btn-outcome-action is-details"
                            title="حجز موعد جديد لنفس المريض"
                            onClick={() => openQuickBooking(a)}
                          >
                            <CalendarPlus size={15} />
                            <span>حجز جديد</span>
                          </button>
                          {['confirmed', 'completed'].includes(a.status) && (
                            <button
                              type="button"
                              className="btn-outcome-action is-details"
                              title="كتابة روشتة وبرنامج غذائي"
                              onClick={() =>
                                setPrescriptionPatient({
                                  name: a.name,
                                  phone: a.whatsapp || a.phone,
                                })
                              }
                            >
                              <Printer size={15} />
                              <span>روشتة</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {(appointmentsQuery.data?.total ?? 0) > 20 && (
            <footer className="awaiting-panel-footer appointments-list-pager">
              <button
                type="button"
                className="btn-awaiting-toggle-more"
                disabled={page <= 1 || appointmentsQuery.isFetching}
                onClick={() => setPage(page - 1)}
              >
                <ChevronRight size={15} />
                <span>السابق</span>
              </button>
              <span className="awaiting-footer-note">
                صفحة {page} من {Math.max(1, Math.ceil((appointmentsQuery.data?.total ?? 0) / 20))}
              </span>
              <button
                type="button"
                className="btn-awaiting-toggle-more"
                disabled={
                  !appointmentsQuery.data ||
                  page * 20 >= appointmentsQuery.data.total ||
                  appointmentsQuery.isFetching
                }
                onClick={() => setPage(page + 1)}
              >
                <span>التالي</span>
                <ChevronLeft size={15} />
              </button>
            </footer>
          )}
        </section>
        {current && (
          <>
            <div
              className="appointment-review-scrim"
              aria-label="إغلاق تفاصيل الموعد"
              onClick={() => setSelected('')}
            />
            <AppointmentReview
              key={current.reference}
              a={current}
              onClose={() => setSelected('')}
              onDone={() => refreshAdmin(client)}
              onRebook={openQuickBooking}
              onDeleted={(deleted, scope) =>
                showActionToast(
                  scope === 'case'
                    ? `تم حذف حالة «${deleted.name}» وجميع مواعيدها وسجلاتها نهائياً.`
                    : `تم حذف موعد «${deleted.name}» (#${deleted.reference}) نهائياً.`,
                  'success',
                )
              }
            />
          </>
        )}
      </div>

      <Modal
        open={manual || !!quickBookingPatient}
        onClose={() => {
          setManual(false);
          setQuickBookingPatient(null);
        }}
        title={
          quickBookingPatient
            ? `حجز موعد جديد للمريض: ${quickBookingPatient.name}`
            : 'إضافة موعد يدوي في العيادة'
        }
        className="manual-booking-dialog"
      >
        {(manual || quickBookingPatient) && (
          <ManualBooking
            key={
              quickBookingPatient
                ? `rebook-${quickBookingPatient.userId || quickBookingPatient.phone}-${quickBookingPatient.name}`
                : 'manual-new'
            }
            initialPatient={quickBookingPatient}
            onCancel={() => {
              setManual(false);
              setQuickBookingPatient(null);
            }}
            onDone={(booked) => {
              setManual(false);
              setQuickBookingPatient(null);
              refreshAdmin(client);
              if (booked?.name) {
                const whenLabel = booked.queueOnly
                  ? 'بطابور اليوم'
                  : booked.time
                    ? `الساعة ${timeLabel(booked.time)}`
                    : '';
                const dayLabel = dateLabel(booked.date, {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                });
                const arrivalSuffix = booked.arrivedNow ? ' — وتم تسجيل حضوره بصالة الانتظار' : '';
                showActionToast(
                  `تم تأكيد وتسجيل موعد «${booked.name}» (${dayLabel}${whenLabel ? ` · ${whenLabel}` : ''})${arrivalSuffix} بنجاح.`,
                  'success',
                );
              } else {
                showActionToast('تم تأكيد وتسجيل الموعد في السيستم بنجاح.', 'success');
              }
            }}
          />
        )}
      </Modal>

      <DietPrescriptionModal
        key={
          (prescriptionPatient?.phone || '') +
          '-' +
          (prescriptionPatient?.name || '') +
          '-' +
          String(!!prescriptionPatient)
        }
        open={!!prescriptionPatient}
        onClose={() => setPrescriptionPatient(null)}
        defaultData={
          prescriptionPatient
            ? {
                patientName: prescriptionPatient.name,
                patientPhone: prescriptionPatient.phone,
              }
            : undefined
        }
      />

      {/* Skip / No-Show Quick Action Modal */}
      <Modal
        open={!!skipModalPatient}
        onClose={() => setSkipModalPatient(null)}
        title="تخطي أو تسجيل عدم حضور للمريض"
      >
        {skipModalPatient && (
          <div className="skip-modal-content">
            <p style={{ margin: 0, fontSize: '13.5px', color: '#334155', lineHeight: 1.6 }}>
              المريض <strong>{skipModalPatient.name}</strong> ({slotDisplay(skipModalPatient)}) لم
              يدخل الكشف حتى الآن. اختاري الإجراء المطلوب:
            </p>

            <div className="skip-modal-choice-box">
              <button
                type="button"
                className="btn-skip-choice is-postpone"
                onClick={() => handlePostponeAndNext(skipModalPatient, 1)}
              >
                <div className="skip-choice-icon">
                  <FastForward size={18} />
                </div>
                <div className="skip-choice-text">
                  <strong>تأجيل دور واحد (يدخل بعد الحالة الجاية مباشرة)</strong>
                  <span>يتبدّل دوره خطوة واحدة للخلف عشان اللي جاهز يدخل مكانه.</span>
                </div>
              </button>

              <button
                type="button"
                className="btn-skip-choice is-postpone"
                onClick={() => handlePostponeAndNext(skipModalPatient, 2)}
              >
                <div className="skip-choice-icon">
                  <FastForward size={18} />
                </div>
                <div className="skip-choice-text">
                  <strong>تأجيل دورين (يدخل بعد حالتين)</strong>
                  <span>يتأخر خطوتين في الطابور بدل ما يترمي لآخر اليوم كله.</span>
                </div>
              </button>

              <button
                type="button"
                className="btn-skip-choice is-postpone"
                onClick={() => handlePostponeAndNext(skipModalPatient, 999)}
              >
                <div className="skip-choice-icon">
                  <Clock size={20} />
                </div>
                <div className="skip-choice-text">
                  <strong>تأجيل لآخر الدور وتخطي للآن (المريض متأخر جداً)</strong>
                  <span>يظل حجزه قائماً وينزل لنهاية طابور اليوم.</span>
                </div>
              </button>

              <button
                type="button"
                className="btn-skip-choice is-noshow"
                onClick={() => handleConfirmNoShowAndNext(skipModalPatient)}
              >
                <div className="skip-choice-icon">
                  <UserX size={20} />
                </div>
                <div className="skip-choice-text">
                  <strong>تسجيل عدم حضور نهائياً (لم يحضر) واستدعاء التالي</strong>
                  <span>يُغلق الموعد كـ "لم يحضر" ويُفك حجز دوره، وينتقل الدور للمريض التالي.</span>
                </div>
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
              <button
                type="button"
                className="btn-inbody-cancel-clean"
                onClick={() => setSkipModalPatient(null)}
              >
                إلغاء التراجع
              </button>
            </div>
          </div>
        )}
      </Modal>

      <AdvancedCapacityModal
        open={capacityModalOpen}
        onClose={() => setCapacityModalOpen(false)}
        selectedAgendaDate={agendaDate}
        initialTab={capacityModalTab}
        onSaved={() => {
          client.invalidateQueries({ queryKey: ['admin', 'capacity'] });
          client.invalidateQueries({ queryKey: ['admin', 'appointments'] });
        }}
      />

      <DoctorPauseModal
        open={pauseModalOpen}
        onClose={() => setPauseModalOpen(false)}
        onConfirm={handleConfirmPause}
        isBusy={shiftBusy}
      />

      <EndOfDayReportModal
        open={eodReportOpen}
        onClose={() => setEodReportOpen(false)}
        initialDate={agendaDate}
      />

      <InBodyCollectionModal
        open={inbodyCollectionOpen}
        onClose={() => setInbodyCollectionOpen(false)}
        initialDate={agendaDate}
      />
    </>
  );
}

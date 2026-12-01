import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { PatientLastVisit, DoctorPauseReason } from '@future/shared';
import { DoctorShiftBar } from './DoctorShiftBar';
import { DoctorPauseModal } from './DoctorPauseModal';
import { EndOfDayReportModal } from '../reports/EndOfDayReportModal';
import {
  Activity,
  AlertCircle,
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
  UserPlus,
  UserRound,
  Users,
  UserX,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '../../../components/StatusBadge';
import { DatePicker } from '../../../components/forms/DatePicker';
import { WhatsAppIcon } from '../../../components/icons/WhatsAppIcon';
import { Button, ErrorState, Loading, Modal } from '../../../components/ui';
import {
  addDays,
  dateLabel,
  fullDateLabel,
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
import { AwaitingOutcomeQueue } from './AwaitingOutcomeQueue';
import { AdvancedCapacityModal } from './AdvancedCapacityModal';
import { DailyRemindersModal } from './DailyRemindersModal';
import { ManualBooking, type ManualBookingPatient } from './ManualBooking';

export function AdminAppointments() {
  const client = useQueryClient();
  const results = useRef<HTMLHeadingElement>(null);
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
  const [quickBookingPatient, setQuickBookingPatient] = useState<ManualBookingPatient | null>(null);
  const [prescriptionPatient, setPrescriptionPatient] = useState<{ name: string; phone: string } | null>(null);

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
  const [capacityModalTab, setCapacityModalTab] = useState<'weekly' | 'specific' | 'slots'>('weekly');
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
  const clinicDefaultLimit = dailyLimitData?.maxPatients || 12;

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
    { key: 'pending', label: 'بانتظار الموافقة', dotColor: '#f59e0b', subLabel: 'مؤقت / طلب جديد بانتظار الاعتماد' },
    { key: 'confirmed', label: 'مؤكد', dotColor: '#10b981', subLabel: 'موعد مؤكد وتم تثبيته بالعيادة' },
    { key: 'completed', label: 'مكتمل', dotColor: '#3b82f6', subLabel: 'تم الكشف وإنهاء الاستشارة' },
    { key: 'rejected', label: 'مرفوض', dotColor: '#ef4444', subLabel: 'تم رفض الموعد لعدم التوافق' },
    { key: 'cancelled', label: 'ملغي', dotColor: '#64748b', subLabel: 'أُلغي الحجز' },
    { key: 'expired', label: 'انتهت المهلة', dotColor: '#a855f7', subLabel: 'لم يتم الرد في الوقت المحدد' },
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
    results.current?.focus({ preventScroll: true });
    results.current?.scrollIntoView({ block: 'start' });
  };

  // Live Clinic Queue & Flow Management
  const isTodayAgenda = agendaDate === todayStr;
  const [activeQueueRef, setActiveQueueRef] = useState<string>('');
  const [skipModalPatient, setSkipModalPatient] = useState<any | null>(null);
  const [skippedRefs, setSkippedRefs] = useState<string[]>([]);
  const [lobbyFilter, setLobbyFilter] = useState<'all' | 'waiting' | 'booked' | 'completed'>('all');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const agendaAppointments = agendaQuery.data?.appointments ?? [];
  const confirmedAppointments = agendaAppointments.filter((a) => a.status === 'confirmed');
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
          const xOrder = x.queueOrder ?? new Date(x.arrivedAt!).getTime();
          const yOrder = y.queueOrder ?? new Date(y.arrivedAt!).getTime();
          return xOrder - yOrder;
        }),
    [confirmedAppointments],
  );

  const notArrivedPatients = useMemo(
    () =>
      confirmedAppointments
        .filter((a) => !a.arrivedAt && !a.sessionStartedAt)
        .sort((x, y) => x.time.localeCompare(y.time)),
    [confirmedAppointments],
  );

  const prioritizedQueue = useMemo(() => {
    const ordered = [...inSessionPatients, ...waitingPatients, ...notArrivedPatients];
    const unskipped = ordered.filter((a) => !skippedRefs.includes(a.reference));
    const skipped = ordered.filter((a) => skippedRefs.includes(a.reference));
    return [...unskipped, ...skipped];
  }, [inSessionPatients, waitingPatients, notArrivedPatients, skippedRefs]);

  const currentActivePatient = isTodayAgenda
    ? inSessionPatients[0] ||
      confirmedAppointments.find((a) => a.reference === activeQueueRef) ||
      prioritizedQueue[0] ||
      null
    : null;

  const isSessionRunning = Boolean(
    currentActivePatient?.sessionStartedAt && !currentActivePatient?.sessionEndedAt,
  );

  const nextActivePatient =
    isTodayAgenda && currentActivePatient
      ? prioritizedQueue.find((a) => a.reference !== currentActivePatient.reference) || null
      : null;

  // Tick live timer every second when an active session is running or patients are waiting in lobby
  useEffect(() => {
    if (!isTodayAgenda || (!isSessionRunning && waitingPatients.length === 0)) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), isSessionRunning ? 1000 : 15000);
    return () => clearInterval(id);
  }, [isTodayAgenda, isSessionRunning, waitingPatients.length]);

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
    if (avgDurationMins !== null && confirmedAppointments.length > 0) {
      const currentElapsed =
        isSessionRunning && currentActivePatient?.sessionStartedAt
          ? Math.max(0, Math.floor((nowMs - new Date(currentActivePatient.sessionStartedAt).getTime()) / 60000))
          : 0;
      const currentRemaining = isSessionRunning ? Math.max(1, avgDurationMins - currentElapsed) : 0;
      const otherRemainingCount = Math.max(0, confirmedAppointments.length - (isSessionRunning ? 1 : 0));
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
    isSessionRunning,
    currentActivePatient?.sessionStartedAt,
    nowMs,
  ]);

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
    if (!window.confirm('هل تودين تأكيد إنهاء عمل العيادة لهذا اليوم؟')) return;
    try {
      setShiftBusy(true);
      await adminApi.endDoctorShift({ date: agendaDate });
      refreshAdmin(client);
    } catch (err: any) {
      alert(err.message || 'تعذر إنهاء العمل');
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

  const handleCheckIn = async (patient: any) => {
    try {
      setBusyActionRef(patient.reference);
      await adminApi.decision(patient.reference, { action: 'check_in' });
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
      refreshAdmin(client);
    } catch (err: any) {
      alert(err.message || 'تعذر التراجع عن تسجيل الوصول');
    } finally {
      setBusyActionRef('');
    }
  };

  const handleStartSession = async (patient: any) => {
    try {
      setBusyActionRef(patient.reference);
      await adminApi.decision(patient.reference, { action: 'start_session' });
      setActiveQueueRef(patient.reference);
      setSkippedRefs((prev) => prev.filter((r) => r !== patient.reference));
      refreshAdmin(client);
    } catch (err: any) {
      alert(err.message || 'تعذر بدء الكشف');
    } finally {
      setBusyActionRef('');
    }
  };

  const handleUndoStartSession = async (patient: any) => {
    try {
      setBusyActionRef(patient.reference);
      await adminApi.decision(patient.reference, { action: 'undo_start_session' });
      setActiveQueueRef('');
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
      refreshAdmin(client);
    } catch (err: any) {
      alert(err.message || 'تعذر إعادة ترتيب الصالة');
    } finally {
      setBusyActionRef('');
    }
  };

  const handleCompleteAndNext = async (patient: any, startNextImmediately = false) => {
    try {
      setBusyActionRef(patient.reference);
      await adminApi.decision(patient.reference, { action: 'complete' });
      if (startNextImmediately && nextActivePatient) {
        await adminApi.decision(nextActivePatient.reference, { action: 'start_session' });
        setActiveQueueRef(nextActivePatient.reference);
      } else if (nextActivePatient) {
        setActiveQueueRef(nextActivePatient.reference);
      } else {
        setActiveQueueRef('');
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
      if (nextActivePatient) {
        setActiveQueueRef(nextActivePatient.reference);
      } else {
        setActiveQueueRef('');
      }
      setSkippedRefs((prev) => prev.filter((r) => r !== patient.reference));
      setSkipModalPatient(null);
      refreshAdmin(client);
    } catch (err: any) {
      alert(err.message || 'تعذر تسجيل عدم الحضور');
    } finally {
      setBusyActionRef('');
    }
  };

  const handlePostponeAndNext = async (patient: any) => {
    try {
      setBusyActionRef(patient.reference);
      await adminApi.decision(patient.reference, {
        action: 'skip_queue',
        reason: 'تخطي مؤقت لتقديم الحالات الحاضرة بالصالة',
      });
      setSkippedRefs((prev) => [...prev, patient.reference]);
      if (nextActivePatient) {
        setActiveQueueRef(nextActivePatient.reference);
      }
      setSkipModalPatient(null);
      refreshAdmin(client);
    } catch {
      setSkippedRefs((prev) => [...prev, patient.reference]);
      if (nextActivePatient) {
        setActiveQueueRef(nextActivePatient.reference);
      }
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
      <ConsoleTitle title="المواعيد وطلبات الحجز">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <Button onClick={() => setEodReportOpen(true)} kind="secondary" icon={false}>
            <FileText size={17} /> تقرير نهاية اليوم
          </Button>
          <Button onClick={() => setManual(true)} icon={false}>
            <Plus size={18} /> إضافة موعد يدوي
          </Button>
        </div>
      </ConsoleTitle>
      <section className="admin-appointment-tools" aria-label="إجراءات المواعيد">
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
                  onClick={() => setSearch('')}
                  aria-label="مسح البحث"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          <Button type="submit" kind="outline" icon={false}>بحث</Button>
        </form>
      </section>

      {awaitingQuery.data && (
        <AwaitingOutcomeQueue
          appointments={awaitingQuery.data.appointments}
          total={awaitingQuery.data.total}
          onOpen={setSelected}
        />
      )}

      {/* جدول مواعيد اليوم · المطلوب منكِ اليوم */}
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
                    {agendaDate === todayStr ? 'جدول مواعيد اليوم • المطلوب منك اليوم' : `جدول مواعيد: ${dateLabel(agendaDate)}`}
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
                    <span>{dateLabel(agendaDate, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
                  </span>
                  <span className="today-chamber-sep">•</span>
                  <div className="today-chamber-capacity-inline">
                    <Gauge size={13} />
                    <span>
                      سعة {agendaDate === todayStr ? 'اليوم' : 'المحدد'}: <strong>{effectiveAgendaLimit} حالة</strong>
                      {isCustomAgendaDate && <span className="today-custom-badge"> (مخصصة)</span>}
                    </span>
                    <span className="today-chamber-sep">•</span>
                    <span>
                      المتبقي: <strong className={agendaRemainingSeats <= 3 ? 'text-urgent' : 'text-emerald'}>{agendaRemainingSeats} مقعد</strong>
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
                <ChevronDown size={15} className={`collapse-icon ${agendaCollapsed ? 'is-flipped' : ''}`} />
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
                تم إخفاء قائمة المرضى مؤقتاً ({agendaBookedCount} حالات مسجلة) • اضغطي هنا أو على السهم لإعادة فتح القائمة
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
              <span style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>أيام سريعة:</span>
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
                    <span>{isTodayD ? 'اليوم' : offset === 1 ? 'غداً' : dateLabel(d, { weekday: 'short' })}</span>
                    <span className="chip-count" dir="ltr">{d.split('-')[2]}</span>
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
            <small>جدول هذا اليوم مريح وهادئ، تظهر الحجوزات المؤكدة هنا فور تسجيلها أو حجزها.</small>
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
                  <span>العودة لمواعيد اليوم ({dateLabel(todayStr, { weekday: 'short' })})</span>
                </button>
              </div>
            )}

            {/* Doctor Shift & Schedule Drift Control Bar */}
            {isTodayAgenda && (
              <DoctorShiftBar
                shift={doctorShiftQuery.data?.shift}
                drift={clinicDriftQuery.data}
                isToday={isTodayAgenda}
                onStartShift={handleStartShift}
                onEndShift={handleEndShift}
                onOpenPauseModal={() => setPauseModalOpen(true)}
                onResumeShift={handleResumeShift}
                isBusy={shiftBusy}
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
                    <strong className="ctp-value">{todayTimeMetrics.notArrivedCount} حالة</strong>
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
            {isTodayAgenda && currentActivePatient && (
              <div className={`live-clinic-chamber ${isSessionRunning ? 'is-running' : ''}`}>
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
                      الدور الحالي: {completedAppointments.length + 1} من {agendaAppointments.length}
                    </span>
                    <span className="live-stat-pill is-completed">
                      {completedAppointments.length} مكتملة
                    </span>
                    <span className="live-stat-pill">
                      {waitingPatients.length} بالصالة
                    </span>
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
                        <span className="live-chamber-badge-service">
                          {currentActivePatient.serviceTitle}
                        </span>
                        {typeof currentActivePatient.age === 'number' && currentActivePatient.age > 0 && (
                          <span className="live-chamber-badge-file" style={{ background: '#ecfdf5', color: '#065f46', borderColor: '#a7f3d0' }}>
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
                            background: currentActivePatient.bookingSource === 'admin' ? '#f0fdf4' : '#eff6ff',
                            color: currentActivePatient.bookingSource === 'admin' ? '#166534' : '#1d4ed8',
                            fontWeight: 750,
                            padding: '2px 8px',
                            borderRadius: '6px',
                            border: `1px solid ${currentActivePatient.bookingSource === 'admin' ? '#bbf7d0' : '#bfdbfe'}`,
                          }}
                        >
                          {currentActivePatient.bookingSource === 'admin' ? 'تسجيل إداري' : 'حجز من الموقع'}
                        </span>
                        {!isSessionRunning && (
                          <span
                            className={`live-lobby-stage-badge ${
                              currentActivePatient.arrivedAt ? 'is-arrived' : 'is-pending-arrival'
                            }`}
                          >
                            {currentActivePatient.arrivedAt
                              ? `بالصالة منذ ${elapsedMinutesSince(currentActivePatient.arrivedAt)} د`
                              : 'لم يسجل وصول بعد'}
                          </span>
                        )}
                      </div>
                      <div className="live-chamber-meta">
                        <span className="live-chamber-time-highlight">
                          <Clock size={13} aria-hidden="true" />
                          ميعاد الحجز: {timeLabel(currentActivePatient.time)}
                        </span>
                        {currentActivePatient.arrivedAt && (
                          <span>• وصل: {formatCairoClock(currentActivePatient.arrivedAt)}</span>
                        )}
                        {currentActivePatient.sessionStartedAt && (
                          <span>• بدأ: {formatCairoClock(currentActivePatient.sessionStartedAt)}</span>
                        )}
                        <span dir="ltr">• {currentActivePatient.phone}</span>
                      </div>
                    </div>
                  </div>

                  {isSessionRunning && currentActivePatient.sessionStartedAt && (() => {
                    const mins = elapsedMinutesSince(currentActivePatient.sessionStartedAt);
                    const timerState = mins >= 25 ? 'is-overtime' : mins >= 15 ? 'is-long' : 'is-normal';
                    const timerStatusText =
                      mins >= 25 ? 'تجاوز 25 د' : mins >= 15 ? 'جلسة مطوّلة' : 'مدة طبيعية';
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
                          onClick={() => void handleCompleteAndNext(currentActivePatient, false)}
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
                            onClick={() => void handleCompleteAndNext(currentActivePatient, true)}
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
                        onClick={() => setPrescriptionPatient({ name: currentActivePatient.name, phone: currentActivePatient.whatsapp || currentActivePatient.phone })}
                        title="تحرير روشتة دايت سريعة"
                      >
                        <Printer size={14} />
                        <span>روشتة دايت</span>
                      </button>

                      <a
                        href={whatsappUrl(
                          currentActivePatient.whatsapp || currentActivePatient.phone,
                          `أهلاً بك ${currentActivePatient.name}، معك د. رنا الشوري - مركز المستقبل بخصوص موعدك اليوم.`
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
                  <div className={`live-chamber-next-bar ${nextActivePatient.arrivedAt ? 'is-arrived' : ''}`}>
                    <div className="live-next-identity">
                      <span className="live-next-avatar" aria-hidden="true">
                        {nextActivePatient.name.slice(0, 1)}
                      </span>
                      <div className="live-next-stack">
                        <div className="live-next-row-top">
                          <span className={`live-next-tag ${nextActivePatient.arrivedAt ? 'is-arrived' : 'is-scheduled'}`}>
                            {nextActivePatient.arrivedAt ? (
                              <UserCheck size={11} aria-hidden="true" />
                            ) : (
                              <Clock size={11} aria-hidden="true" />
                            )}
                            <span>{nextActivePatient.arrivedAt ? 'التالي بالصالة' : 'التالي بالجدول'}</span>
                          </span>
                          <strong className="live-next-name">{nextActivePatient.name}</strong>
                          <span className={`live-next-status-pill ${nextActivePatient.arrivedAt ? 'is-arrived' : 'is-pending'}`}>
                            {nextActivePatient.arrivedAt
                              ? `بالصالة منذ ${elapsedMinutesSince(nextActivePatient.arrivedAt)} د`
                              : 'لم يصل بعد'}
                          </span>
                        </div>
                        <div className="live-next-row-sub">
                          <span className="live-next-time-pill">
                            <Clock size={11} aria-hidden="true" />
                            <span>{timeLabel(nextActivePatient.time)}</span>
                          </span>
                          <span className="live-next-service">{nextActivePatient.serviceTitle}</span>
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
            {isTodayAgenda && !currentActivePatient && confirmedAppointments.length === 0 && completedAppointments.length > 0 && (
              <div className="live-all-done-banner">
                <div className="lcad-left">
                  <div className="lcad-icon-wrap">
                    <CheckCircle2 size={24} />
                  </div>
                  <div className="lcad-text">
                    <strong>اكتملت جميع كشوفات اليوم بنجاح ({completedAppointments.length} حالات مكتملة)</strong>
                    <p>
                      {todayTimeMetrics.avgDurationMins !== null
                        ? `تم تسجيل كافة الزيارات بمتوسط ${todayTimeMetrics.avgDurationMins} دقيقة للكشف وتحديث التحليلات بالكامل.`
                        : 'تم تسجيل كافة الزيارات وتحديث التحليلات وحسابات اليوم بالكامل.'}
                    </p>
                  </div>
                </div>
                <Link to="/admin/dashboard" className="lcad-analytics-btn">
                  <span>عرض إحصائيات وأرباح اليوم</span>
                  <ChevronLeft size={15} />
                </Link>
              </div>
            )}

            {/* Today Agenda / Cases Queue Panel (Matching Awaiting Outcome Queue UI/UX PRO MAX) */}
            {agendaAppointments.length > 0 && (() => {
              const baseCards = agendaQuery.data.appointments.filter((a) => {
                if (['expired', 'cancelled', 'rejected'].includes(a.status)) return false;
                if (isTodayAgenda && currentActivePatient && a.reference === currentActivePatient.reference) {
                  return false;
                }
                if (isTodayAgenda) {
                  if (lobbyFilter === 'waiting') return a.status === 'confirmed' && Boolean(a.arrivedAt && !a.sessionStartedAt);
                  if (lobbyFilter === 'booked') return a.status === 'confirmed' && !a.arrivedAt && !a.sessionStartedAt;
                  if (lobbyFilter === 'completed') return a.status === 'completed';
                }
                return true;
              });

              // Order Today cards: Waiting in Lobby (arrivedAt ASC) -> Booked not arrived (time ASC) -> Completed/No-Show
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
                    if (rank(x) === 0 && x.arrivedAt && y.arrivedAt) {
                      const xOrder = x.queueOrder ?? new Date(x.arrivedAt).getTime();
                      const yOrder = y.queueOrder ?? new Date(y.arrivedAt).getTime();
                      return xOrder - yOrder;
                    }
                    return x.time.localeCompare(y.time);
                  })
                : baseCards;

              const totalValid = agendaAppointments.filter((a) => !['expired', 'cancelled', 'rejected'].includes(a.status)).length;

              return (
                <section className="today-agenda-panel" aria-labelledby="today-agenda-heading">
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
                            {isTodayAgenda ? 'قائمة حالات اليوم' : `جدول مواعيد (${dateLabel(agendaDate, { day: 'numeric', month: 'short' })})`}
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
                      <div className="awaiting-tabs-group" role="tablist" aria-label="تصفية طابور اليوم">
                        {[
                          {
                            key: 'all' as const,
                            label: 'الكل',
                            icon: CalendarDays,
                            count: totalValid,
                          },
                          { key: 'waiting' as const, label: 'في الصالة الآن', icon: UserCheck, count: waitingPatients.length },
                          { key: 'booked' as const, label: 'لم يصلوا بعد', icon: Clock, count: notArrivedPatients.length },
                          { key: 'completed' as const, label: 'مكتملة', icon: CheckCircle2, count: completedAppointments.length },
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
                        const isCurrentRoom = isTodayAgenda && a.reference === currentActivePatient?.reference;
                        const isWaitingInLobby = isTodayAgenda && a.status === 'confirmed' && Boolean(a.arrivedAt && !a.sessionStartedAt);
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
                                    <strong className="today-agenda-patient-name">{a.name}</strong>
                                    {a.fileNumber && (
                                      <span className="today-tag-file">
                                        ملف <bdi dir="ltr">#{a.fileNumber}</bdi>
                                      </span>
                                    )}
                                    {typeof a.age === 'number' && a.age > 0 && (
                                      <span className="today-tag-age">السن: {a.age}</span>
                                    )}
                                    <span className={`today-tag-source ${a.bookingSource === 'admin' ? 'is-admin' : 'is-web'}`}>
                                      {a.bookingSource === 'admin' ? 'تسجيل إداري' : 'حجز من الموقع'}
                                    </span>
                                    {a.serviceId === 'followup' && (
                                      <span className="today-tag-followup">إعادة</span>
                                    )}
                                  </div>
                                  <div className="today-agenda-sub-row">
                                    <span className="today-agenda-service-title">{a.serviceTitle}</span>
                                    <a
                                      href={whatsappUrl(
                                        a.whatsapp || a.phone,
                                        `أهلاً بحضرتك ${a.name}، معك مركز المستقبل للتغذية بخصوص موعد ${a.serviceTitle} ${agendaDate === todayStr ? 'اليوم' : 'يوم ' + dateLabel(agendaDate)} الساعة ${timeLabel(a.time)}.`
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
                                  <span className="awaiting-badge-time">
                                    <Clock size={13} />
                                    <span>{timeLabel(a.time)}</span>
                                  </span>
                                  <span className="awaiting-badge-date">
                                    <Calendar size={13} />
                                    <span>{agendaDate === todayStr ? 'اليوم' : dateLabel(agendaDate, { weekday: 'short', day: 'numeric' })}</span>
                                  </span>
                                </div>

                                <div className="awaiting-urgency-row">
                                  {a.status === 'completed' ? (
                                    <span className="awaiting-urgency-chip is-completed">
                                      <CheckCircle2 size={13} />
                                      <span>حضر وتم الكشف{a.actualDurationMinutes ? ` (${a.actualDurationMinutes} د)` : ''}</span>
                                    </span>
                                  ) : isWaitingInLobby ? (
                                    <span className="awaiting-urgency-chip is-waiting">
                                      <UserCheck size={13} />
                                      <span>دور #{waitingIdx + 1} بالصالة{a.arrivedAt ? ` (${elapsedMinutesSince(a.arrivedAt)} د)` : ''}</span>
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
                                      <span>{agendaDate > todayStr ? 'موعد قادم' : 'موعد سابق'}</span>
                                    </span>
                                  )}
                                </div>

                                {a.waitingPrediction && a.status === 'confirmed' && !isCurrentRoom && !isWaitingInLobby && (
                                  <div className="today-waiting-subtext">
                                    <span>متوقع الدخول: ~ {a.waitingPrediction.estimatedStartTime}</span>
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
                                              <div className="today-agenda-reorder-group" title="ترتيب الدور بالصالة">
                                                <button
                                                  type="button"
                                                  className="btn-today-agenda-reorder"
                                                  disabled={busyActionRef === a.reference || waitingIdx <= 0}
                                                  onClick={() => void handleMoveWaiting(a.reference, 'up')}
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
                                                  onClick={() => void handleMoveWaiting(a.reference, 'down')}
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
                                    onClick={() => setPrescriptionPatient({ name: a.name, phone: a.whatsapp || a.phone })}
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

      <DailyRemindersModal
        open={remindersOpen}
        onClose={() => setRemindersOpen(false)}
        appointments={todayAppointments}
        todayStr={todayStr}
      />

      <div className={'booking-console-grid ' + (current ? 'has-detail' : '')}>
        <section className="console-panel">
          {/* Card Header Containing Title & Key Actions */}
          <div className="console-panel-card-header">
            <div className="console-panel-card-title-group">
              <div className="console-panel-header-icon" aria-hidden="true">
                <CalendarDays size={20} />
              </div>
              <div className="console-panel-headings">
                <h2 className="admin-appointment-results" ref={results} tabIndex={-1}>
                  قائمة المواعيد
                </h2>
                <p className="console-panel-subtitle">إدارة وتصفية ومتابعة مواعيد العيادة والحجوزات</p>
              </div>
            </div>
            <div className="console-panel-card-actions">
              <Button
                kind="outline"
                className="console-panel-reminder-btn"
                onClick={() => setRemindersOpen(true)}
                disabled={todayAppointments.length === 0}
                icon={false}
              >
                <WhatsAppIcon size={16} />
                <span>تذكيرات مواعيد اليوم</span>
              </Button>
            </div>
          </div>

          {/* Modern Segmented Status Tabs */}
          <div className="admin-tabs-segmented" role="tablist" aria-label="تصفية حالة الحجز">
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
                count: counts?.todayTotal ?? counts?.confirmedToday ?? agendaQuery.data?.appointments.length ?? 0,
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
                  : !isTodayTab && !isChangesTab && status === tab.key && date !== todayStr && !changes;
              const IconComp = tab.icon;

              return (
                <button
                  type="button"
                  key={tab.key}
                  role="tab"
                  aria-selected={isActive}
                  className={`admin-tab-pill ${isActive ? 'is-active' : ''}`}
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
                  <IconComp size={15} />
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && (
                    <span className={`admin-tab-count ${tab.isAlert ? 'is-alert' : ''}`}>
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Modern Filter & Search Controls */}
          <div className="admin-filters-bar-modern">
            <div className="admin-filter-chip-group">
              <div
                className="filter-chip-select"
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('.custom-datepicker-popup')) return;
                  const btn = e.currentTarget.querySelector<HTMLButtonElement>('.custom-datepicker-trigger');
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
                      ? services.data?.services.find((s) => s.id === service)?.title || 'خدمة محددة'
                      : 'كل الخدمات الطبية'
                  }
                >
                  <Stethoscope size={15} className="dropdown-trigger-icon" />
                  <span className="dropdown-trigger-label">
                    {service
                      ? services.data?.services.find((s) => s.id === service)?.title || 'خدمة محددة'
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

          {appointmentsQuery.isPending ? (
            <Loading />
          ) : appointmentsQuery.error ? (
            <ErrorState
              message={appointmentsQuery.error.message}
              onRetry={() => void appointmentsQuery.refetch()}
            />
          ) : !appointmentsQuery.data?.appointments.length ? (
            <div className="portal-empty">
              <CalendarDays />
              <h2>لا توجد مواعيد بهذا الاختيار.</h2>
              <p>سيظهر هنا كل طلب جديد بعد إرساله من الموقع.</p>
            </div>
          ) : (
            <>
              <div className="console-table-wrap">
                <table className="console-table">
                  <thead>
                    <tr>
                      <th className="th-client">
                        <span className="th-content-pro">
                          <UserRound size={14} />
                          العميل / رقم الطلب
                        </span>
                      </th>
                      <th className="th-service">
                        <span className="th-content-pro">
                          <Clock size={14} />
                          الخدمة والموعد
                        </span>
                      </th>
                      <th className="th-status">
                        <span className="th-content-pro">
                          <CheckCircle2 size={14} />
                          حالة الحجز
                        </span>
                      </th>
                      <th className="th-actions">
                        <span className="sr-only">الإجراءات</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {appointmentsQuery.data.appointments.map((a) => (
                      <tr key={a.reference} className={selected === a.reference ? 'selected' : ''}>
                        <td className="td-client">
                          <div className="table-person-pro">
                            <span className="table-avatar-pro">{a.name.slice(0, 1)}</span>
                            <div className="person-details-stack">
                              <strong className="person-name-strong">{a.name}</strong>
                              <div className="person-tags-row">
                                {typeof a.age === 'number' && a.age > 0 && (
                                  <span className="file-tag-pill" style={{ background: '#ecfdf5', color: '#065f46', borderColor: '#a7f3d0' }} title="السن / العمر">
                                    {a.age} سنة
                                  </span>
                                )}
                                {a.fileNumber ? (
                                  <span className="file-tag-pill" dir="rtl" title="رقم الملف الطبي الدائم للمريض">
                                    ملف #{a.fileNumber}
                                  </span>
                                ) : null}
                                  <span className="ref-tag-pill" dir="ltr" title="كود حجز هذا الموعد">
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
                                    title="مصدر تسجيل هذا الموعد"
                                  >
                                    {a.bookingSource === 'admin' ? 'تسجيل إداري' : 'حجز من الموقع'}
                                  </span>
                                </div>
                                {a.lastVisit && (
                                  <div className="table-patient-visit-indicator">
                                    <span
                                      className={`last-visit-badge is-${a.lastVisit.statusBadge}`}
                                      title={
                                        a.lastVisit.hasPreviousVisit
                                          ? `آخر زيارة مسجلة: ${a.lastVisit.lastDate} (${a.lastVisit.serviceTitle || ''})`
                                          : 'مريض جديد - لم يُسجل له كشف سابق'
                                      }
                                    >
                                      {a.lastVisit.statusBadge === 'valid' && <CheckCircle2 size={11} />}
                                      {a.lastVisit.statusBadge === 'expired' && <AlertCircle size={11} />}
                                      {a.lastVisit.statusBadge === 'registered' && <UserCheck size={11} />}
                                      {a.lastVisit.statusBadge === 'new' && <UserPlus size={11} />}
                                      <span>
                                        {a.lastVisit.hasPreviousVisit
                                          ? `آخر كشف: ${a.lastVisit.history?.[0]?.humanRelative || a.lastVisit.lastDate}`
                                          : a.lastVisit.isRegisteredPatient
                                            ? 'أول زيارة بالجدول'
                                            : 'أول زيارة بالعيادة'}
                                      </span>
                                    </span>
                                  </div>
                                )}
                            </div>
                          </div>
                        </td>
                        <td className="td-service">
                          <div className="table-service-stack">
                            <strong className="service-title-strong">{a.serviceTitle}</strong>
                            <div className="appointment-timing-pill">
                              <CalendarDays size={13} />
                              <span>{fullDateLabel(a.date)}</span>
                              <span className="timing-bullet">·</span>
                              <Clock size={13} />
                              <span dir="ltr">{timeLabel(a.time)}</span>
                              <span className={`timing-rel-chip ${a.date === todayStr ? 'is-today' : ''}`}>
                                {relativeDateLabel(a.date)}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="td-status">
                          <div className="status-cell-stack">
                            <StatusBadge status={a.status} />
                            {a.reschedule && (
                              <span className="reschedule-alert-chip">
                                <RefreshCw size={11} />
                                طلب تغيير وقت
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="td-actions">
                          <div className="table-actions-cell">
                            <button
                              type="button"
                              className={`table-details-btn ${a.status === 'pending' ? 'is-pending' : ''} ${selected === a.reference ? 'is-open' : ''}`}
                              onClick={() => setSelected(a.reference)}
                              title="عرض كافة تفاصيل الموعد"
                            >
                              <Zap size={14} />
                              <span>{selected === a.reference ? 'مفتوح' : 'التفاصيل'}</span>
                            </button>
                            <button
                              type="button"
                              className="table-rebook-btn"
                              title="حجز موعد جديد (كشف أو إعادة) لهذا المريض بنفس بياناته"
                              onClick={() => openQuickBooking(a)}
                            >
                              <CalendarPlus size={15} />
                              <span>حجز جديد</span>
                            </button>
                            <a
                              href={whatsappUrl(
                                a.whatsapp || a.phone,
                                `أهلاً بحضرتك ${a.name}، معك دكتورة د. رنا ياسر الشوري بخصوص موعد ${a.serviceTitle} يوم ${dateLabel(a.date)} الساعة ${timeLabel(a.time)} في مركز المستقبل للتغذية.`
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="table-whatsapp-btn"
                              title="مراسلة المريض عبر واتساب مباشرة"
                            >
                              <WhatsAppIcon size={15} color="#166534" />
                              <span>واتساب</span>
                            </a>
                            {['confirmed', 'completed'].includes(a.status) && (
                              <button
                                type="button"
                                className="table-rx-action-btn"
                                title="كتابة روشتة وبرنامج غذائي لهذا العميل"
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
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mobile-bookings">
                {appointmentsQuery.data.appointments.map((a) => (
                  <article className="mobile-booking-card" key={a.reference}>
                    <div className="mbc-card-topbar">
                      <div className="status-cell-stack">
                        <StatusBadge status={a.status} />
                        {a.reschedule && (
                          <span className="reschedule-alert-chip">
                            <RefreshCw size={10} />
                            طلب تغيير وقت
                          </span>
                        )}
                      </div>
                      <div className="mbc-meta-tags">
                        <span className={`user-type-tag ${a.userId ? 'is-user' : 'is-guest'}`}>
                          {a.userId ? 'حساب مريض' : 'حجز ضيف'}
                        </span>
                        <span className="ref-tag-pill" dir="ltr" title="كود حجز هذا الموعد">
                          #{a.reference}
                        </span>
                      </div>
                    </div>

                    <div className="mbc-patient-row">
                      <span className="table-avatar-pro">{a.name.slice(0, 1)}</span>
                      <div className="mbc-patient-text">
                        <strong className="person-name-strong">{a.name}</strong>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          {typeof a.age === 'number' && a.age > 0 && (
                            <span className="file-tag-pill" style={{ background: '#ecfdf5', color: '#065f46', borderColor: '#a7f3d0' }}>
                              {a.age} سنة
                            </span>
                          )}
                          {a.fileNumber && (
                            <span className="file-tag-pill" dir="rtl" title="رقم الملف الطبي للمريض">
                              ملف #{a.fileNumber}
                            </span>
                          )}
                          {a.lastVisit && (
                            <span className={`last-visit-badge is-${a.lastVisit.statusBadge}`}>
                              {a.lastVisit.statusBadge === 'valid' && <CheckCircle2 size={10} />}
                              {a.lastVisit.statusBadge === 'expired' && <AlertCircle size={10} />}
                              {a.lastVisit.statusBadge === 'registered' && <UserCheck size={10} />}
                              {a.lastVisit.statusBadge === 'new' && <UserPlus size={10} />}
                              <span>
                                {a.lastVisit.hasPreviousVisit
                                  ? `آخر كشف: ${a.lastVisit.history?.[0]?.humanRelative || a.lastVisit.lastDate}`
                                  : a.lastVisit.isRegisteredPatient
                                    ? 'أول زيارة بالجدول'
                                    : 'أول كشف بالعيادة'}
                              </span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mbc-service-row">
                      <strong className="service-title-strong">
                        {a.serviceTitle}
                      </strong>
                      <div className="appointment-timing-pill">
                        <span className="timing-part">
                          <CalendarDays size={13} />
                          <span>{dateLabel(a.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                        </span>
                        <span className="timing-bullet">·</span>
                        <span className="timing-part">
                          <Clock size={13} />
                          <span dir="ltr">{timeLabel(a.time)}</span>
                        </span>
                        <span className={`timing-rel-chip ${a.date === todayStr ? 'is-today' : ''}`}>
                          {relativeDateLabel(a.date)}
                        </span>
                      </div>
                    </div>

                    <div className="mbc-actions-grid">
                      <button
                        type="button"
                        className={`mobile-details-btn ${a.status === 'pending' ? 'is-pending' : ''} ${selected === a.reference ? 'is-open' : ''}`}
                        onClick={() => setSelected(a.reference)}
                        title="عرض كافة تفاصيل الموعد"
                      >
                        <Zap size={14} />
                        <span>{selected === a.reference ? 'مفتوح' : 'التفاصيل'}</span>
                      </button>
                      <button
                        type="button"
                        className="mobile-rebook-btn"
                        title="حجز موعد جديد (كشف أو إعادة) لهذا المريض بنفس بياناته"
                        onClick={() => openQuickBooking(a)}
                      >
                        <CalendarPlus size={14} />
                        <span>حجز جديد</span>
                      </button>
                      <a
                        href={whatsappUrl(
                          a.whatsapp || a.phone,
                          `أهلاً بحضرتك ${a.name}، معك دكتورة د. رنا ياسر الشوري بخصوص موعد ${a.serviceTitle} يوم ${dateLabel(a.date)} الساعة ${timeLabel(a.time)} في مركز المستقبل للتغذية.`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mobile-whatsapp-btn"
                        title="مراسلة المريض عبر واتساب مباشرة"
                      >
                        <WhatsAppIcon size={14} color="#166534" />
                        <span>واتساب</span>
                      </a>
                      {['confirmed', 'completed'].includes(a.status) && (
                        <button
                          type="button"
                          className="mobile-rx-action-btn"
                          title="كتابة روشتة وبرنامج غذائي لهذا العميل"
                          onClick={() =>
                            setPrescriptionPatient({
                              name: a.name,
                              phone: a.whatsapp || a.phone,
                            })
                          }
                        >
                          <Printer size={14} />
                          <span>روشتة</span>
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
          <div className="console-pagination">
            <span>{appointmentsQuery.data?.total ?? 0} موعد</span>
            <div className="row">
              <Button
                icon={false}
                kind="light"
                disabled={page <= 1 || appointmentsQuery.isFetching}
                onClick={() => setPage(page - 1)}
              >
                السابق
              </Button>
              <span>{page}</span>
              <Button
                icon={false}
                kind="light"
                disabled={
                  !appointmentsQuery.data ||
                  page * 20 >= appointmentsQuery.data.total ||
                  appointmentsQuery.isFetching
                }
                onClick={() => setPage(page + 1)}
              >
                التالي
              </Button>
            </div>
          </div>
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
            onDone={() => {
              setManual(false);
              setQuickBookingPatient(null);
              refreshAdmin(client);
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
              المريض <strong>{skipModalPatient.name}</strong> (موعده الساعة {timeLabel(skipModalPatient.time)}) لم يدخل الكشف حتى الآن. اختاري الإجراء المطلوب:
            </p>

            <div className="skip-modal-choice-box">
              <button
                type="button"
                className="btn-skip-choice is-postpone"
                onClick={() => handlePostponeAndNext(skipModalPatient)}
              >
                <div className="skip-choice-icon">
                  <Clock size={20} />
                </div>
                <div className="skip-choice-text">
                  <strong>تأجيل لآخر الدور وتخطي للآن (المريض متأخر في الطريق)</strong>
                  <span>يظل حجزه قائماً، وينتقل الدور فوراً للمريض التالي بالانتظار لكسب الوقت.</span>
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
                  <span>يُغلق الموعد كـ "لم يحضر" ويُسجل في إحصائيات اليوم، وينتقل الدور للمريض التالي.</span>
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
    </>
  );
}

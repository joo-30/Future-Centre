import { z } from 'zod';
import { dateSchema, timeSchema } from './dates.js';
import { phoneSchema } from './phone.js';
import type { DailyZakatStatus, ExpenseCategory } from './portal.js';

export const bookingSchema = z
  .object({
    serviceId: z.string().min(1, 'اختاري الخدمة.'),
    date: dateSchema,
    time: timeSchema,
    name: z.string().trim().min(3, 'اكتبي اسمك بالكامل.').max(100),
    phone: phoneSchema,
    whatsapp: z.union([z.literal(''), phoneSchema]).optional(),
    consent: z.boolean().refine(Boolean, 'نحتاج موافقتك على التواصل بخصوص طلبك.'),
  })
  .strict();

export type BookingInput = z.input<typeof bookingSchema>;

export type BookingData = z.output<typeof bookingSchema>;

export const rescheduleSchema = z.object({ date: dateSchema, time: timeSchema }).strict();

export const statuses = [
  'pending',
  'confirmed',
  'rejected',
  'cancelled',
  'expired',
  'completed',
  'no_show',
] as const;

export type AppointmentStatus = (typeof statuses)[number];

export const statusLabels: Record<AppointmentStatus, string> = {
  pending: 'بانتظار الموافقة',
  confirmed: 'مؤكد',
  rejected: 'مرفوض',
  cancelled: 'ملغي',
  expired: 'انتهت مهلة الطلب',
  completed: 'مكتمل',
  no_show: 'لم يحضر',
};

export type BookingSource = 'website' | 'admin';

export interface Availability {
  date: string;
  serviceId: string;
  timezone: string;
  slots: {
    time: string;
    available: boolean;
    reason: 'available' | 'booked' | 'blocked' | 'past';
    bookedCount?: number;
    capacity?: number;
    /** Turn-based scheduling: the turn number this time belongs to. */
    turnNumber?: number;
    /** Turn-based scheduling: when this turn ends (start of the next one). */
    endTime?: string;
    /** True for extra overflow turns offered only to the dashboard after the daily cap is reached. */
    isExtraTurn?: boolean;
  }[];
  closed: boolean;
  message: string;
  /** 'turns' when the day is divided into numbered turns from the daily limit. */
  mode?: 'turns' | 'duration';
  /** Average minutes between turns on this day (turn mode only). */
  turnPaceMinutes?: number;
  /** Next sequential turn number that will be assigned to a new booking on this date. */
  nextTurnNumber?: number;
  planning?: {
    plannedDurationMinutes: number;
    safetyBufferMinutes: number;
    totalBlockedMinutes: number;
    isInitialDefault: boolean;
  };
  dailyCapacity?: {
    limit: number;
    remaining: number;
    bookedCount: number;
    isFull: boolean;
    showToPatients: boolean;
  };
}

export interface HistoryEvent {
  status: AppointmentStatus;
  at: string;
  message: string;
}

export type ClinicQueueStage = 'booked' | 'waiting' | 'in_session' | 'completed';

export interface AppointmentPublic {
  reference: string;
  serviceId: string;
  serviceTitle: string;
  date: string;
  time: string;
  duration: number;
  plannedDurationMinutes?: number;
  safetyBufferMinutes?: number;
  bookedDurationMinutes?: number;
  bookingSource?: BookingSource;
  overlapOverridden?: boolean;
  /** Turn-based scheduling: the patient's turn number for the day. */
  turnNumber?: number | null;
  /** Turn-based scheduling: 2 for a long visit holding two consecutive turns. */
  turnSpan?: number;
  /** True when added from the dashboard as an unscheduled flex-queue turn (no fixed clock time). */
  isQueueOnly?: boolean;
  status: AppointmentStatus;
  firstName: string;
  phoneMasked: string;
  price: number | null;
  holdUntil: string | null;
  history: HistoryEvent[];
  reschedule: { date: string; time: string; requestedAt: string } | null;
  canCancel: boolean;
  canReschedule: boolean;
  qrToken?: string;
  queueStage?: ClinicQueueStage;
  arrivedAt?: string | null;
  sessionStartedAt?: string | null;
  sessionEndedAt?: string | null;
  actualDurationMinutes?: number | null;
  queueOrder?: number | null;
  /** Waiting-room order: manual order when set, otherwise the booked turn time (epoch ms). */
  queueSortKey?: number;
  driftAnalysis?: AppointmentDriftAnalysis;
  waitingPrediction?: WaitingPrediction;
  channel?: ConsultationChannel;
  onlineDetails?: OnlineConsultationDetails | null;
  age?: number | null;
  recordedByName?: string;
  subscriptionId?: string | null;
  subscriptionSessionNumber?: number | null;
  subscriptionTitle?: string;
}

export interface ActiveSubscriptionSummary {
  id: string;
  programId: string;
  programTitle: string;
  sessionsTotal: number;
  sessionsUsed: number;
  remainingSessions: number;
  startDate: string;
  endDate: string;
  paymentMode?: 'per_session' | 'upfront';
  perSessionPrice?: number;
}

export interface BookingResult {
  appointment: AppointmentPublic;
  trackingToken: string;
  replayed: boolean;
}

export interface PatientVisitHistoryItem {
  reference: string;
  date: string;
  time: string;
  serviceId: string;
  serviceTitle: string;
  status: string;
  price?: number | null;
  daysAgo: number;
  humanRelative: string;
}

export interface PatientLastVisit {
  hasPreviousVisit: boolean;
  isRegisteredPatient?: boolean;
  fileNumber?: number;
  lastDate?: string;
  daysAgo?: number;
  serviceId?: string;
  serviceTitle?: string;
  isConsultationValid: boolean;
  isUpcomingPrimary?: boolean;
  daysRemaining?: number;
  statusBadge: 'valid' | 'expired' | 'registered' | 'new';
  humanLabel: string;
  history?: PatientVisitHistoryItem[];
  activeSubscription?: ActiveSubscriptionSummary | null;
}

export interface PatientVisitEligibility {
  hasPreviousVisit: boolean;
  isRegisteredPatient?: boolean;
  fileNumber?: number;
  lastDate?: string;
  daysAgo?: number;
  serviceId?: string;
  serviceTitle?: string;
  isConsultationValid: boolean;
  isUpcomingPrimary?: boolean;
  daysRemaining?: number;
  suggestedServiceId: string;
  humanLabel: string;
  notice: string;
  history?: PatientVisitHistoryItem[];
  activeSubscription?: ActiveSubscriptionSummary | null;
}

export interface AdminAppointment extends AppointmentPublic {
  /** Registration order among bookings for the same clinic date. */
  dailyCaseNumber?: number;
  name: string;
  phone: string;
  whatsapp: string;
  userId: string | null;
  fileNumber?: number;
  patientCreditBalance?: number;
  creditUsed?: number;
  creditAdded?: number;
  createdAt: string;
  lastVisit?: PatientLastVisit;
}

// -------------------------------------------------------------
// Clinic Time & Operations Management (Phase 1)
// -------------------------------------------------------------

export type DoctorPauseReason = 'phone_call' | 'emergency' | 'break' | 'other';

export const pauseReasonLabels: Record<DoctorPauseReason, string> = {
  phone_call: 'مكالمة هاتفية',
  emergency: 'ظرف طارئ',
  break: 'استراحة قصيرة',
  other: 'سبب آخر',
};

export interface DoctorPauseEntry {
  id: string;
  startedAt: string;
  endedAt?: string | null;
  durationMinutes?: number | null;
  reason: DoctorPauseReason;
  notes?: string;
}

export interface DoctorShiftPublic {
  date: string;
  doctorName?: string;
  dayOpenedAt?: string | null;
  startedAt?: string | null;
  endedAt?: string | null;
  isPaused: boolean;
  currentPauseStartedAt?: string | null;
  currentPauseReason?: DoctorPauseReason | null;
  currentPauseNotes?: string;
  pauses: DoctorPauseEntry[];
  totalPausedMinutes: number;
}

export type DelayPrimaryCause =
  | 'doctor_shift_delay'
  | 'patient_late_arrival'
  | 'prior_consultation_overrun'
  | 'doctor_pause'
  | 'on_time'
  | 'ahead_of_schedule';

export const delayCauseLabels: Record<DelayPrimaryCause, string> = {
  doctor_shift_delay: 'تأخر بداية عمل الدكتورة',
  patient_late_arrival: 'تأخر المريض عن موعده',
  prior_consultation_overrun: 'طول الكشف السابق',
  doctor_pause: 'توقف مؤقت أثناء العمل',
  on_time: 'في الموعد المحدد',
  ahead_of_schedule: 'متقدم عن الجدول',
};

export interface AppointmentDriftAnalysis {
  scheduledTime: string;
  actualStartTime?: string | null;
  driftMinutes: number; // positive = late, negative = early
  primaryCause: DelayPrimaryCause;
  breakdown: {
    doctorShiftDelayMinutes: number;
    patientLateArrivalMinutes: number;
    priorOverrunMinutes: number;
    doctorPauseMinutes: number;
  };
  explanation: string;
}

export interface WaitingPrediction {
  reference: string;
  queueOrder: number;
  queueStage: 'in_session' | 'waiting' | 'booked';
  estimatedStartTime: string; // e.g. "01:45 م"
  estimatedWaitMinutes: number;
  expectedDurationMinutes?: number;
  note?: string;
  confidence: 'high' | 'medium' | 'estimated';
  isDynamicEstimate: true;
  /** Today, before the doctor has arrived: no live estimate yet, the booked time is shown. */
  awaitingDoctor?: boolean;
}

export interface ClinicOperationalStatus {
  status: 'ahead' | 'delayed' | 'on_schedule' | 'not_started';
  driftMinutes: number; // absolute difference
  signedDriftMinutes: number; // positive = late, negative = early
  label: string; // e.g. "العيادة متأخرة 15 دقيقة عن الجدول"
  doctorShiftStarted: boolean;
  doctorShiftEnded: boolean;
  isPaused: boolean;
  activePauseReason?: string;
  activePauseElapsedMinutes?: number;
  activePatientRef?: string | null;
}

// -------------------------------------------------------------
// Online Consultation Operations
// -------------------------------------------------------------

export type ConsultationChannel = 'clinic' | 'online';
export type OnlineChannelType = 'website' | 'whatsapp' | 'phone_call' | 'zoom' | 'other';
export type OnlineConsultationStatus =
  | 'booked'
  | 'waiting'
  | 'in_session'
  | 'interrupted'
  | 'resumed'
  | 'completed';

export type OnlineInterruptionReason =
  | 'connection_lost'
  | 'audio_video_issue'
  | 'doctor_interrupted'
  | 'patient_interrupted'
  | 'other';

export const onlineInterruptionLabels: Record<OnlineInterruptionReason, string> = {
  connection_lost: 'انقطاع اتصال الإنترنت',
  audio_video_issue: 'مشكلة في الصوت أو الكاميرا',
  doctor_interrupted: 'انقطاع من طرف الطبيبة',
  patient_interrupted: 'انقطاع من طرف المريض',
  other: 'سبب آخر',
};

export const onlineStatusLabels: Record<OnlineConsultationStatus, string> = {
  booked: 'محجوزة',
  waiting: 'المريض بالانتظار',
  in_session: 'الاستشارة جارية',
  interrupted: 'انقطع الاتصال مؤقتاً',
  resumed: 'مستأنفة',
  completed: 'مكتملة',
};

export interface OnlineInterruption {
  id: string;
  startedAt: string;
  endedAt?: string | null;
  durationMinutes?: number | null;
  reason: OnlineInterruptionReason;
  notes?: string;
}

export interface OnlineConsultationDetails {
  channelType: OnlineChannelType;
  patientJoinedAt?: string | null;
  sessionStartedAt?: string | null;
  sessionEndedAt?: string | null;
  isInterrupted: boolean;
  currentInterruptionStartedAt?: string | null;
  currentInterruptionReason?: OnlineInterruptionReason | null;
  currentInterruptionNotes?: string;
  interruptions: OnlineInterruption[];
  totalInterruptedMinutes: number;
  netDurationMinutes?: number | null;
  totalElapsedMinutes?: number | null;
  status: OnlineConsultationStatus;
  notes?: string;
}

// -------------------------------------------------------------
// End-of-Day Operational & Financial Report
// -------------------------------------------------------------

export type DailyReportStatus = 'draft' | 'final';

export interface ReportDiscountItem {
  reference: string;
  date: string;
  patientName: string;
  serviceTitle: string;
  originalPrice: number;
  paidPrice: number;
  discountAmount: number;
  kind: 'free' | 'discount';
  isSubscription?: boolean;
  recordedByName?: string;
}

export interface EndOfDayReport {
  date: string; // YYYY-MM-DD
  generatedAt: string; // ISO
  status: DailyReportStatus;
  clinicName: string;
  doctorName: string;
  receptionistName?: string;
  summaryNotes?: string;

  metrics: {
    totalBookings: number;
    completedTotal: number;
    clinicVisitsCompleted: number;
    onlineConsultationsCompleted: number;
    noShowCount: number;
    cancelledCount: number;
    unresolvedCount: number;

    actualCollectedRevenue: number;
    clinicAppointmentsRevenue: number;
    deviceSessionsCollectedRevenue: number;
    subscriptionsCollectedRevenue: number;
    inbodyCollectedRevenue?: number;
    inbodyPaidCount?: number;
    outstandingUncollectedAmount: number;
    refundedAmount: number;
    dailyDrawerExpenses?: number;
    monthlyBudgetExpenses?: number;
    netDailyDrawerRevenue?: number;
    freeVisitsCount?: number;
    discountedVisitsCount?: number;
    totalDiscountsAmount?: number;

    newPatientsCount: number;
    returningPatientsCount: number;

    averageWaitMinutes: number;
    averageConsultationDurationMinutes: number;
    doctorShiftStartedAt?: string | null;
    doctorShiftEndedAt?: string | null;
    doctorShiftTotalMinutes: number;
    doctorShiftPausedMinutes: number;
    doctorShiftActiveMinutes: number;

    onlineCompletedCount: number;
    onlineAverageDurationMinutes: number;
    onlineTotalInterruptedMinutes: number;
  };

  appointmentsList: Array<{
    reference: string;
    fileNumber?: number | null;
    patientName: string;
    phone: string;
    channel: ConsultationChannel;
    serviceTitle: string;
    status: AppointmentStatus;
    scheduledTime: string;
    actualStartTime?: string | null;
    actualEndTime?: string | null;
    durationMinutes?: number | null;
    price: number;
    originalPrice?: number;
    discountAmount?: number;
    isSubscriptionCovered?: boolean;
    subscriptionSessionNumber?: number | null;
    paid: boolean;
    isNewPatient: boolean;
  }>;

  discountsList?: ReportDiscountItem[];

  inbodyList?: Array<{
    id: string;
    patientName: string;
    patientPhone: string;
    weight: number;
    feeAmount: number;
    recordedByName?: string;
  }>;

  inbodyCollectionsList?: InBodyCollectionPublic[];

  unresolvedAppointments: Array<{
    reference: string;
    patientName: string;
    scheduledTime: string;
    channel: ConsultationChannel;
    serviceTitle: string;
    status: string;
  }>;

  expensesList?: Array<{
    id: string;
    title: string;
    category: string;
    fundingSource: 'daily_drawer' | 'monthly_budget';
    amount: number;
    createdByName?: string;
  }>;

  zakat?: DailyZakatStatus;
}

export type MonthlyReportStatus = 'draft' | 'final';

export interface MonthlyReport {
  month: string; // YYYY-MM
  monthLabel: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  generatedAt: string; // ISO
  status: MonthlyReportStatus;
  finalizedAt?: string | null;
  finalizedByName?: string;
  clinicName: string;
  doctorName: string;
  summaryNotes?: string;

  metrics: {
    grossRevenue: number;
    clinicAppointmentsRevenue: number;
    deviceSessionsCollectedRevenue: number;
    subscriptionsCollectedRevenue: number;
    inbodyCollectedRevenue?: number;
    inbodyPaidCount?: number;

    totalExpenses: number;
    dailyDrawerExpenses: number;
    monthlyBudgetExpenses: number;
    refundedAmount: number;
    zakatExpectedAmount: number;
    zakatRecordedAmount: number;
    zakatRemainingAmount: number;

    netClinicIncome: number;
    profitMarginPercent: number;
    outstandingAppointmentsAmount: number;
    outstandingDeviceDebtAmount: number;

    totalBookings: number;
    completedTotal: number;
    clinicVisitsCompleted: number;
    onlineConsultationsCompleted: number;
    noShowCount: number;
    cancelledCount: number;
    unresolvedCount: number;

    uniquePatientsCount: number;
    newPatientsCount: number;
    returningPatientsCount: number;
    subscriptionsStartedCount: number;
    deviceCoursesStartedCount: number;
    deviceSessionsAttendedCount: number;

    workingDaysCount: number;
    averageWaitMinutes: number;
    averageConsultationDurationMinutes: number;
    totalDoctorShiftActiveMinutes: number;
    totalDoctorShiftPausedMinutes: number;
    freeVisitsCount?: number;
    discountedVisitsCount?: number;
    totalDiscountsAmount?: number;
  };

  previousMonth: {
    month: string;
    monthLabel: string;
    grossRevenue: number;
    totalExpenses: number;
    netClinicIncome: number;
    completedTotal: number;
    uniquePatientsCount: number;
    revenueDeltaPercent: number | null;
    netIncomeDeltaPercent: number | null;
    patientsDeltaPercent: number | null;
  };

  servicesBreakdown: Array<{
    serviceId: string;
    title: string;
    bookingsCount: number;
    completedCount: number;
    revenue: number;
    sharePercent: number;
  }>;

  subscriptionsBreakdown: Array<{
    programId: string;
    title: string;
    count: number;
    revenue: number;
  }>;

  devicePackagesBreakdown: Array<{
    packageId: string;
    title: string;
    coursesCount: number;
    sessionsAttended: number;
    collectedRevenue: number;
  }>;

  paymentMethodsBreakdown: Array<{
    method: 'cash' | 'vodafone_cash' | 'card' | 'instapay' | 'other';
    count: number;
    amount: number;
  }>;

  expensesByCategory: Array<{
    category: ExpenseCategory;
    amount: number;
    count: number;
    drawerAmount: number;
    budgetAmount: number;
  }>;

  monthlyBudgetItems: Array<{
    id: string;
    date: string;
    title: string;
    category: ExpenseCategory;
    billingMonth?: string;
    amount: number;
    createdByName?: string;
  }>;

  discountsList?: ReportDiscountItem[];

  dailyBreakdown: Array<{
    date: string;
    completedCount: number;
    clinicCount: number;
    onlineCount: number;
    appointmentsRevenue: number;
    deviceRevenue: number;
    subscriptionsRevenue: number;
    inbodyRevenue?: number;
    grossRevenue: number;
    drawerExpenses: number;
    budgetExpenses: number;
    netRevenue: number;
    reportStatus: 'final' | 'draft' | 'none';
  }>;
}

export interface InBodyCollectionPublic {
  id: string;
  date: string;
  amount: number;
  patientName: string;
  notes: string;
  recordedByName: string;
  createdAt: string;
}

import { AppointmentPublic } from './appointments.js';
import { DayHours } from './catalog.js';
import type { DeviceCourse } from './device-sessions.js';

export interface InterestPublic {
  id: string;
  reference: string;
  programId: string;
  programTitle: string;
  name: string;
  phone?: string;
  userId: string | null;
  priceSnapshot: number | null;
  status: 'new' | 'contacted' | 'converted' | 'closed';
  createdAt: string;
}

export interface Subscription {
  id: string;
  reference: string;
  userId: string | null;
  name: string;
  phone?: string;
  programId: string;
  programTitle: string;
  price: number | null;
  sessionsTotal: number;
  sessionsUsed: number;
  startDate: string;
  endDate: string;
  status: 'pending' | 'active' | 'paused' | 'completed' | 'cancelled';
  paymentMode?: 'per_session' | 'upfront';
  perSessionPrice?: number;
  notes?: string;
  recordedByName?: string;
}

export interface InBodyRecordPublic {
  id: string;
  userId?: string | null;
  patientName: string;
  patientPhone: string;
  date: string;
  weight: number;
  bodyFatPercent?: number;
  muscleMass?: number;
  waterPercent?: number;
  visceralFat?: number;
  waistCm?: number;
  doctorNotes?: string;
  isPaid?: boolean;
  feeAmount?: number;
  recordedByName?: string;
  createdAt?: string;
}

export interface PrescriptionPublic {
  id: string;
  userId?: string | null;
  patientName: string;
  patientPhone: string;
  date: string;
  nextDate?: string;
  age?: string;
  height?: string;
  goal: string;
  weight: string;
  targetWeight: string;
  bodyFatPercent?: string;
  muscleMass?: string;
  waterPercent?: string;
  breakfast: string;
  snack1: string;
  lunch: string;
  snack2: string;
  dinner: string;
  waterIntake: string;
  supplements: string;
  instructions: string;
  createdAt?: string;
}

export interface NotificationPublic {
  id: string;
  userId?: string | null;
  patientPhone: string;
  type: 'prescription' | 'appointment' | 'inbody' | 'subscription' | 'system';
  title: string;
  body: string;
  link?: string;
  read: boolean;
  createdAt: string;
}

export interface AccountData {
  notifications?: NotificationPublic[];
  unreadNotificationsCount?: number;
  appointments: AppointmentPublic[];
  interests: InterestPublic[];
  subscriptions: Subscription[];
  inbody?: InBodyRecordPublic[];
  prescriptions?: PrescriptionPublic[];
}

export interface ScheduleData {
  hours: DayHours[];
  blocks: { date: string; start: string; end: string; reason: string }[];
  demoSchedule: boolean;
}

export type ExpenseCategory =
  | 'supplies'
  | 'hospitality'
  | 'maintenance'
  | 'transport'
  | 'rent_utilities'
  | 'zakat'
  | 'other';

export interface DailyZakatStatus {
  date: string;
  enabled: boolean;
  ratePerCase: number;
  completedCases: number;
  expectedAmount: number;
  recordedAmount: number;
  remainingAmount: number;
  isSettled: boolean;
  recordedExpenseId?: string;
}

export type ExpenseFundingSource = 'daily_drawer' | 'monthly_budget';

export interface ExpensePublic {
  id: string;
  date: string;
  title: string;
  category: ExpenseCategory;
  fundingSource: ExpenseFundingSource;
  billingMonth?: string;
  amount: number;
  notes?: string;
  createdByName?: string;
  createdAt: string;
}

export interface ExpenseLedgerSummary {
  startDate: string;
  endDate: string;
  totalAmount: number;
  drawerAmount: number;
  budgetAmount: number;
  periodGrossRevenue: number;
  periodNetRevenue: number;
  uncoveredDeficit: number;
  byCategory: { category: ExpenseCategory; amount: number; count: number }[];
}

export interface ExpenseBalanceInfo {
  date: string;
  dailyGrossRevenue: number;
  dailyDrawerExpenses: number;
  availableDailyDrawer: number;
  monthStart: string;
  monthEnd: string;
  monthGrossRevenue: number;
  monthTotalExpenses: number;
  availableMonthBalance: number;
  monthRestricted?: boolean;
}

export interface AnalyticsPeriodDay {
  date: string;
  scheduledMinutes: number;
  /** Turn mode: number of bookable turns on this day (0 when closed or turn mode is off). */
  turnCapacity?: number;
  completed: number;
  booked: number;
  visitMinutes: number;
  revenue?: number;
  expectedRevenue?: number;
  expenses?: number;
  drawerExpenses?: number;
  budgetExpenses?: number;
  netRevenue?: number;
}

export interface AnalyticsPeriod {
  range: 'today' | 'week' | 'month';
  startDate: string;
  endDate: string;
  revenue: number;
  expectedRevenue?: number;
  appointmentRevenue?: number;
  subscriptionRevenue?: number;
  inbodyRevenue?: number;
  expenses?: number;
  drawerExpenses?: number;
  budgetExpenses?: number;
  netRevenue?: number;
  uncoveredDeficit?: number;
  booked: number;
  completed: number;
  confirmed: number;
  pending: number;
  noShow: number;
  attendanceRate: number;
  services: { id: string; title: string; booked: number; completed: number }[];
  scheduledMinutes: number;
  visitMinutes: number;
  /** Turn mode: total bookable turns in the period. */
  turnCapacity?: number;
  /** Subscriptions that started inside the period. */
  subscriptionsStarted?: number;
  days: AnalyticsPeriodDay[];
}

export interface ClinicAnalytics {
  date: string;
  today: string;
  weekStart: string;
  weekEnd: string;
  timezone: string;
  demoSchedule: boolean;
  day: {
    received: number;
    booked: number;
    completed: number;
    pending: number;
    confirmed: number;
    noShow: number;
    services: { id: string; title: string; booked: number; completed: number }[];
  };
  week: {
    received: number;
    days: {
      date: string;
      scheduledMinutes: number;
      turnCapacity?: number;
      completed: number;
      booked?: number;
      visitMinutes: number;
    }[];
    subscriptionsStarted: number;
    subscriptionsActive: number;
  };
  period?: AnalyticsPeriod;
}

export interface PatientClinicalNote {
  id: string;
  userId?: string | null;
  patientPhone: string;
  patientName?: string;
  text: string;
  authorName?: string;
  createdAt: string;
}

export interface PatientHistoryAppointment {
  id: string;
  reference: string;
  serviceTitle: string;
  date: string;
  time: string;
  status: string;
  duration: number;
  price: number | null;
}

export interface PatientHistoryMetrics {
  initialWeight: number | null;
  currentWeight: number | null;
  targetWeight: number | null;
  weightDelta: number | null;
  latestFatPercent: number | null;
  latestMuscleMass: number | null;
  latestVisceralFat: number | null;
  latestWaistCm: number | null;
  height: number | null;
  bmi: number | null;
  bmiCategory: string | null;
}

export interface PatientCreditTransaction {
  id: string;
  type: 'add' | 'deduct';
  amount: number;
  balanceAfter: number;
  note: string;
  date: string;
  appointmentRef?: string;
  actorName?: string;
  createdAt: string;
}

export interface PatientHistoryData {
  patient: {
    id?: string | null;
    fileNumber?: number;
    name: string;
    phone: string;
    role?: string;
    age?: number | null;
    creditBalance?: number;
    createdAt?: string;
  };
  metrics: PatientHistoryMetrics;
  activeSubscription: Subscription | null;
  subscriptions: Subscription[];
  inbodyRecords: InBodyRecordPublic[];
  prescriptions: PrescriptionPublic[];
  appointments: PatientHistoryAppointment[];
  clinicalNotes: PatientClinicalNote[];
  creditHistory?: PatientCreditTransaction[];
  deviceCourses?: DeviceCourse[];
}

export interface PatientDeletePreview {
  patient: {
    id: string | null;
    hasAccount: boolean;
    fileNumber?: number;
    name: string;
    phone: string;
  };
  summary: {
    appointmentsCount: number;
    activeAppointmentsCount: number;
    appointmentsPreview: {
      reference: string;
      serviceTitle: string;
      date: string;
      time: string;
      status: string;
    }[];
    subscriptionsCount: number;
    subscriptionsPreview: {
      id: string;
      programTitle: string;
      status: string;
      sessionsUsed: number;
      sessionsTotal: number;
    }[];
    deviceCoursesCount: number;
    deviceCoursesPreview: {
      id: string;
      reference: string;
      packageTitle: string;
      completedSessions: number;
      totalSessions: number;
      paidAmount: number;
      finalPrice: number;
    }[];
    inbodyCount: number;
    prescriptionsCount: number;
    notesCount: number;
    interestsCount: number;
    notificationsCount: number;
    totalLinkedRecords: number;
  };
}

export interface DevicePackage {
  id: string;
  name: string;
  deviceType: string;
  defaultPrice: number;
  defaultSessions: number;
  description: string;
  active: boolean;
}

export type DevicePaymentMethod = 'cash' | 'vodafone_cash' | 'card' | 'instapay' | 'other';

export interface DevicePaymentRecord {
  id: string;
  date: string;
  time?: string;
  amount: number;
  sessionNumber?: number;
  method: DevicePaymentMethod;
  notes?: string;
  recordedByName?: string;
  createdAt?: string;
}

export interface DeviceSessionAttendanceRecord {
  id: string;
  sessionNumber: number;
  date: string;
  time?: string;
  targetArea?: string;
  notes?: string;
  paidAmount: number;
  recordedByName?: string;
  createdAt?: string;
}

export interface DeviceCourse {
  id: string;
  reference: string;
  patientId?: string | null;
  patientFileNumber?: number | null;
  patientName: string;
  patientPhone: string;
  patientAge?: number | null;
  packageId: string;
  packageTitle: string;
  deviceType?: string;
  basePrice: number;
  discount: number;
  finalPrice: number;
  paidAmount: number;
  remainingAmount: number;
  totalSessions: number;
  completedSessions: number;
  status: 'active' | 'completed' | 'paused' | 'cancelled';
  paymentStatus: 'unpaid' | 'partially_paid' | 'paid_in_full';
  startDate: string;
  expiryDate?: string;
  notes?: string;
  recordedByName?: string;
  payments: DevicePaymentRecord[];
  sessionsLog: DeviceSessionAttendanceRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface DeviceSessionsAnalytics {
  period: 'today' | 'week' | 'month' | 'all';
  startDate: string;
  endDate: string;
  totalCollectedRevenue: number;
  todayCollectedRevenue: number;
  totalOutstandingDebt: number;
  activeCoursesCount: number;
  completedCoursesCount: number;
  todaySessionsCount: number;
  periodSessionsCount: number;
  paymentsCount: number;
  byPackage: {
    packageId: string;
    packageName: string;
    coursesCount: number;
    revenue: number;
  }[];
  byMethod?: {
    method: DevicePaymentMethod;
    amount: number;
    count: number;
  }[];
}

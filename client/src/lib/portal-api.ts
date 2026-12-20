import type {
  AccountData,
  AdminAppointment,
  AppointmentPublic,
  Article,
  Availability,
  ClinicAnalytics,
  ClinicOperationalStatus,
  ClinicSchedulingConfig,
  DailyZakatStatus,
  DayHours,
  DeviceCourse,
  DevicePackage,
  DeviceSessionsAnalytics,
  DoctorPauseReason,
  DoctorShiftPublic,
  EndOfDayReport,
  ExpenseBalanceInfo,
  ExpenseCategory,
  ExpenseFundingSource,
  ExpenseLedgerSummary,
  ExpensePublic,
  InBodyCollectionPublic,
  InBodyRecordPublic,
  InterestPublic,
  MonthlyReport,
  PatientClinicalNote,
  PatientCreditTransaction,
  PatientDeletePreview,
  PatientHistoryData,
  PatientVisitEligibility,
  PrescriptionPublic,
  NotificationPublic,
  ScheduleData,
  Service,
  Subscription,
  UserPublic,
  SuccessStory,
  WaitingPrediction,
} from '@future/shared';
import { request } from './api';
export const send = <T>(url: string, body: unknown, method = 'POST') =>
  request<T>(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
export const authApi = {
  quickRoles: () => request<{ roles: ('admin' | 'receptionist' | 'patient')[] }>('/auth/quick-login'),
  quickLogin: (role: 'admin' | 'receptionist' | 'patient') =>
    send<{ user: UserPublic }>('/auth/quick-login', { role }),
  me: (context?: 'admin' | 'patient') =>
    request<{ user: UserPublic | null }>(
      '/auth/me' + (context ? `?context=${context}` : ''),
      context ? { headers: { 'X-Auth-Context': context } } : {},
    ),
  login: (body: unknown) => send<{ user: UserPublic }>('/auth/login', body),
  register: (body: unknown) =>
    send<{ user: UserPublic; recoveryCode: string }>('/auth/register', body),
  recover: (body: unknown) =>
    send<{ user: UserPublic; recoveryCode: string }>('/auth/recover', body),
  logout: (context?: 'admin' | 'patient') =>
    send('/auth/logout' + (context ? `?context=${context}` : ''), { context }, 'POST'),
  profile: (name: string) => send<{ user: UserPublic }>('/auth/profile', { name }, 'PATCH'),
  password: (body: unknown) => send('/auth/password', body),
};
export const accountApi = {
  availability: (reference: string, date: string) =>
    request<Availability>(
      `/account/appointments/${reference}/availability?` + new URLSearchParams({ date }),
    ),
  get: () => request<AccountData>('/account'),
  claim: (token: string) => send<AppointmentPublic>('/account/claim', { token }),
  cancel: (reference: string) =>
    send<AppointmentPublic>(`/account/appointments/${reference}/cancel`, {}),
  reschedule: (reference: string, date: string, time: string) =>
    send<AppointmentPublic>(`/account/appointments/${reference}/reschedule`, { date, time }),
  notifications: () =>
    request<{ notifications: NotificationPublic[]; unreadCount: number }>('/account/notifications'),
  markNotificationRead: (id: string) =>
    send<{ ok: boolean }>(`/account/notifications/${id}/read`, {}),
  markAllNotificationsRead: () => send<{ ok: boolean }>('/account/notifications/read-all', {}),
  getPushKey: () => request<{ publicKey: string }>('/account/push-key'),
  subscribePush: (subscription: { endpoint: string; keys: { p256dh: string; auth: string } }) =>
    send<{ ok: boolean }>('/account/subscribe-push', { subscription }),
  testPush: () => send<{ ok: boolean }>('/account/test-push', {}),
};
export interface Overview {
  pending: number;
  confirmedToday: number;
  changes: number;
  awaitingOutcome: number;
  newInterests: number;
  patients: number;
  total?: number;
  confirmedTotal?: number;
  completedTotal?: number;
  todayTotal?: number;
  todayRevenue?: number;
  todayExpectedRevenue?: number;
  todaySubscriptionRevenue?: number;
  totalDailyRevenue?: number;
  todayExpenses?: number;
  todayDrawerExpenses?: number;
  todayBudgetExpenses?: number;
  todayNetRevenue?: number;
  todayCompleted?: number;
  todayConfirmed?: number;
  todayPending?: number;
  activeSubscriptionsCount?: number;
  expiringSubscriptionsCount?: number;
}
export interface ClinicSettings {
  name: string;
  subtitle: string;
  phones: string[];
  whatsapp: string;
  address: string;
  city: string;
  demoPrices: boolean;
  zakatEnabled?: boolean;
  zakatPerCase?: number;
}
export interface DailyLimitData {
  enabled: boolean;
  showToPatients?: boolean;
  maxPatients: number;
  slotCapacity?: number;
  slotIntervalMinutes?: number;
  weekdayLimits: Record<string, number>;
  dateOverrides?: Record<string, number>;
  closedMessage: string;
}

export interface DayCapacityStat {
  date: string;
  weekday: number;
  isOpen?: boolean;
  bookedCount: number;
  limit: number;
  remaining: number;
  percent: number;
  isFull: boolean;
  isCustomDate?: boolean;
  isCustomWeekday?: boolean;
}

export interface CapacityResponse {
  dailyLimit: DailyLimitData;
  todayStats: DayCapacityStat;
  upcomingDays: DayCapacityStat[];
  targetDateStats?: DayCapacityStat | null;
  clinicHours?: DayHours[];
}

export const adminApi = {
  analytics: (date = '', range = 'week') => {
    const params = new URLSearchParams();
    if (date) params.set('date', date);
    if (range) params.set('range', range);
    const qs = params.toString();
    return request<ClinicAnalytics>('/admin/analytics' + (qs ? '?' + qs : ''));
  },
  expenseBalance: (date = '') => {
    const qs = date ? '?' + new URLSearchParams({ date }).toString() : '';
    return request<ExpenseBalanceInfo>('/admin/expenses/balance' + qs);
  },
  zakatStatus: (date = '') => {
    const qs = date ? '?' + new URLSearchParams({ date }).toString() : '';
    return request<DailyZakatStatus>('/admin/expenses/zakat' + qs);
  },
  settleZakat: (body?: { date?: string; createdByName?: string }) =>
    send<{
      ok: boolean;
      alreadySettled: boolean;
      status: DailyZakatStatus;
      expense: ExpensePublic | null;
    }>('/admin/expenses/zakat/settle', body ?? {}, 'POST'),
  expenses: (params?: {
    date?: string;
    startDate?: string;
    endDate?: string;
    category?: ExpenseCategory | '';
    fundingSource?: ExpenseFundingSource | '';
    billingMonth?: string;
    createdByName?: string;
    search?: string;
  }) => {
    const sp = new URLSearchParams();
    if (params?.date) sp.set('date', params.date);
    if (params?.startDate) sp.set('startDate', params.startDate);
    if (params?.endDate) sp.set('endDate', params.endDate);
    if (params?.category) sp.set('category', params.category);
    if (params?.fundingSource) sp.set('fundingSource', params.fundingSource);
    if (params?.billingMonth) sp.set('billingMonth', params.billingMonth);
    if (params?.createdByName) sp.set('createdByName', params.createdByName);
    if (params?.search) sp.set('search', params.search);
    const qs = sp.toString();
    return request<{
      expenses: ExpensePublic[];
      totalAmount: number;
      summary: ExpenseLedgerSummary;
    }>('/admin/expenses' + (qs ? '?' + qs : ''));
  },
  createExpense: (body: {
    date?: string;
    title: string;
    category?: ExpenseCategory;
    fundingSource?: ExpenseFundingSource;
    billingMonth?: string;
    createdByName?: string;
    amount: number;
    notes?: string;
  }) => send<{ expense: ExpensePublic }>('/admin/expenses', body, 'POST'),
  updateExpense: (
    id: string,
    body: {
      date?: string;
      title: string;
      category?: ExpenseCategory;
      fundingSource?: ExpenseFundingSource;
      billingMonth?: string;
      createdByName?: string;
      amount: number;
      notes?: string;
    },
  ) => send<{ expense: ExpensePublic }>(`/admin/expenses/${encodeURIComponent(id)}`, body, 'PUT'),
  deleteExpense: (id: string) =>
    send<{ ok: boolean; id: string }>(`/admin/expenses/${encodeURIComponent(id)}`, {}, 'DELETE'),
  availability: (reference: string, date: string) =>
    request<Availability>(
      `/admin/appointments/${reference}/availability?` + new URLSearchParams({ date }),
    ),
  manualAvailability: (serviceId: string, date: string) =>
    request<Availability>('/admin/manual-availability?' + new URLSearchParams({ serviceId, date })),
  overview: () => request<Overview>('/admin/overview'),
  verifyQr: (qrData: string) =>
    send<{
      valid: boolean;
      isLegacy: boolean;
      reference: string;
      appointmentId: string;
      name: string;
      phone: string;
      userId: string | null;
      targetUrl: string;
    }>('/admin/appointments/verify-qr', { qrData }),
  appointments: (query: string) =>
    request<{ appointments: AdminAppointment[]; total: number; page: number }>(
      '/admin/booking-list?' + query,
    ),
  checkVisitEligibility: (params: { phone?: string; userId?: string; date?: string }) => {
    const qs = new URLSearchParams();
    if (params.phone) qs.set('phone', params.phone);
    if (params.userId) qs.set('userId', params.userId);
    if (params.date) qs.set('date', params.date);
    return request<PatientVisitEligibility>(
      '/admin/appointments/check-eligibility?' + qs.toString(),
    );
  },
  awaitingOutcome: () =>
    request<{ appointments: AdminAppointment[]; total: number }>(
      '/admin/appointments/awaiting-outcome',
    ),
  doctorShift: (date = '') =>
    request<{ shift: DoctorShiftPublic }>(
      '/admin/operations/doctor-shift' + (date ? '?date=' + date : ''),
    ),
  openClinicDay: (data?: { date?: string; doctorName?: string }) =>
    send<{ ok: boolean; shift: DoctorShiftPublic }>(
      '/admin/operations/doctor-shift/open-day',
      data || {},
    ),
  startDoctorShift: (data?: { date?: string; doctorName?: string }) =>
    send<{ ok: boolean; shift: DoctorShiftPublic }>(
      '/admin/operations/doctor-shift/start',
      data || {},
    ),
  endDoctorShift: (data?: { date?: string }) =>
    send<{ ok: boolean; shift: DoctorShiftPublic }>(
      '/admin/operations/doctor-shift/end',
      data || {},
    ),
  pauseDoctorShift: (data: { date?: string; reason: DoctorPauseReason; notes?: string }) =>
    send<{ ok: boolean; shift: DoctorShiftPublic }>('/admin/operations/doctor-shift/pause', data),
  resumeDoctorShift: (data?: { date?: string }) =>
    send<{ ok: boolean; shift: DoctorShiftPublic }>(
      '/admin/operations/doctor-shift/resume',
      data || {},
    ),
  resetDoctorShift: (data?: { date?: string }) =>
    send<{ ok: boolean; shift: DoctorShiftPublic }>(
      '/admin/operations/doctor-shift/reset',
      data || {},
    ),
  clinicDrift: (date = '') =>
    request<ClinicOperationalStatus>(
      '/admin/operations/clinic-drift' + (date ? '?date=' + date : ''),
    ),
  waitingPredictions: (date = '') =>
    request<{ date: string; predictions: WaitingPrediction[] }>(
      '/admin/operations/waiting-predictions' + (date ? '?date=' + date : ''),
    ),
  schedulingDurations: () => request<ClinicSchedulingConfig>('/admin/scheduling/durations'),
  saveSchedulingDurations: (body: {
    safetyBufferMinutes: number;
    services: { serviceId: string; plannedDurationMinutes: number | null }[];
  }) => send<{ ok: boolean }>('/admin/scheduling/durations', body, 'PUT'),
  endOfDayReport: (date = '') =>
    request<EndOfDayReport>('/admin/reports/daily' + (date ? '?date=' + date : '')),
  finalizeEndOfDayReport: (data: {
    date: string;
    summaryNotes?: string;
    settleZakat?: boolean;
  }) =>
    send<{ ok: boolean; report: EndOfDayReport }>('/admin/reports/daily/finalize', data),
  monthlyReport: (month = '', force = false) => {
    const qs = new URLSearchParams();
    if (month) qs.set('month', month);
    if (force) qs.set('force', 'true');
    const query = qs.toString();
    return request<MonthlyReport>('/admin/reports/monthly' + (query ? '?' + query : ''));
  },
  finalizeMonthlyReport: (data: { month: string; summaryNotes?: string }) =>
    send<{ ok: boolean; report: MonthlyReport }>('/admin/reports/monthly/finalize', data),
  decision: (reference: string, body: unknown) =>
    send<AppointmentPublic>(`/admin/appointments/${reference}/decision`, body),
  deleteAppointment: (reference: string) =>
    send<{ ok: boolean; reference: string }>(
      `/admin/appointments/${encodeURIComponent(reference)}`,
      {},
      'DELETE',
    ),
  appointmentCaseDeletePreview: (reference: string) =>
    request<PatientDeletePreview>(
      `/admin/appointments/${encodeURIComponent(reference)}/case-delete-preview`,
    ),
  deleteAppointmentCase: (reference: string) =>
    send<{
      ok: boolean;
      deleted: {
        accountDeleted: boolean;
        appointments: number;
        subscriptions: number;
        deviceCourses: number;
        inbody: number;
        prescriptions: number;
        notes: number;
        interests: number;
        notifications: number;
      };
    }>(`/admin/appointments/${encodeURIComponent(reference)}/case`, {}, 'DELETE'),
  reorderQueue: (orderedReferences: string[]) =>
    send<{ ok: boolean }>('/admin/appointments/reorder-queue', { orderedReferences }),
  services: () => request<{ services: Service[] }>('/admin/services'),
  saveService: (s: Service) => send(`/admin/services/${encodeURIComponent(s.id)}`, s, 'PUT'),
  deleteService: (id: string) =>
    send<{ ok: boolean }>(`/admin/services/${encodeURIComponent(id)}`, {}, 'DELETE'),
  articles: () => request<{ articles: Article[] }>('/admin/articles'),
  saveArticle: (a: Article) => send(`/admin/articles/${encodeURIComponent(a.slug)}`, a, 'PUT'),
  deleteArticle: (slug: string) =>
    send<{ ok: boolean }>(`/admin/articles/${encodeURIComponent(slug)}`, {}, 'DELETE'),
  patients: (search = '') =>
    request<{ patients: UserPublic[] }>('/admin/patients?' + new URLSearchParams({ search })),
  createPatient: (data: { name: string; phone: string; password?: string; age?: number | null }) =>
    send<{ user: UserPublic; initialPassword: string; recoveryCode: string }>(
      '/admin/patients',
      data,
      'POST',
    ),
  resetPatientPassword: (id: string, password?: string) =>
    send<{ ok: boolean; temporaryPassword: string; patient: UserPublic }>(
      `/admin/patients/${id}/reset-password`,
      { password },
    ),
  patientDeletePreview: (id: string) =>
    request<PatientDeletePreview>(`/admin/patients/${encodeURIComponent(id)}/delete-preview`),
  deletePatient: (id: string) =>
    send<{
      ok: boolean;
      deleted: {
        appointments: number;
        subscriptions: number;
        deviceCourses: number;
        inbody: number;
        prescriptions: number;
        notes: number;
        interests: number;
        notifications: number;
      };
    }>(`/admin/patients/${encodeURIComponent(id)}`, {}, 'DELETE'),
  interests: () => request<{ interests: InterestPublic[] }>('/admin/program-requests'),
  interest: (id: string, status: string) =>
    send(`/admin/program-requests/${id}`, { status }, 'PATCH'),
  subscriptions: () => request<{ subscriptions: Subscription[] }>('/admin/subscriptions'),
  subscription: (id: string, body: unknown) => send(`/admin/subscriptions/${id}`, body, 'PUT'),
  deleteSubscription: (id: string) =>
    send<{ ok: boolean }>(`/admin/subscriptions/${id}`, {}, 'DELETE'),
  capacity: (days = 14, targetDate?: string) => {
    const params = new URLSearchParams({ days: String(days) });
    if (targetDate) params.set('targetDate', targetDate);
    return request<CapacityResponse>('/admin/capacity?' + params);
  },
  saveCapacity: (body: DailyLimitData) =>
    send<{ ok: boolean; dailyLimit: DailyLimitData }>('/admin/capacity', body, 'PUT'),
  schedule: () => request<ScheduleData>('/admin/schedule'),
  saveSchedule: (s: ScheduleData) => send('/admin/schedule', s, 'PUT'),
  settings: () => request<ClinicSettings>('/admin/settings'),
  saveSettings: (s: ClinicSettings) => send('/admin/settings', s, 'PUT'),
  staffNames: () => request<{ staffNames: string[] }>('/admin/staff-names'),
  saveStaffNames: (staffNames: string[]) =>
    send<{ ok: boolean; staffNames: string[] }>('/admin/staff-names', { staffNames }, 'PUT'),
  inbodyList: (search = '') =>
    request<{ records: InBodyRecordPublic[] }>('/admin/inbody?' + new URLSearchParams({ search })),
  extractInbody: (body: { image?: string; mimeType?: string; text?: string; qrPayload?: string }) =>
    send<{
      ok: boolean;
      data: {
        weight?: number;
        bodyFatPercent?: number;
        muscleMass?: number;
        waterPercent?: number;
        visceralFat?: number;
        waistCm?: number;
        source: 'ai_vision' | 'text_parser';
        rawSummary?: string;
      };
    }>('/admin/inbody/extract', body, 'POST'),
  saveInbody: (body: unknown) => send<InBodyRecordPublic>('/admin/inbody', body, 'POST'),
  deleteInbody: (id: string) => send<{ ok: boolean }>(`/admin/inbody/${id}`, {}, 'DELETE'),
  inbodyCollectionsList: (date?: string) =>
    request<{
      date: string;
      totalAmount: number;
      count: number;
      items: InBodyCollectionPublic[];
    }>('/admin/inbody-collections' + (date ? `?${new URLSearchParams({ date })}` : '')),
  createInbodyCollection: (body: {
    date?: string;
    amount: number;
    patientName?: string;
    notes?: string;
  }) => send<{ item: InBodyCollectionPublic }>('/admin/inbody-collections', body, 'POST'),
  deleteInbodyCollection: (id: string) =>
    send<{ ok: boolean }>(`/admin/inbody-collections/${id}`, {}, 'DELETE'),
  prescriptionsList: (search = '') =>
    request<{ prescriptions: PrescriptionPublic[] }>(
      '/admin/prescriptions?' + new URLSearchParams({ search }),
    ),
  savePrescription: (body: unknown) =>
    send<PrescriptionPublic>('/admin/prescriptions', body, 'POST'),
  deletePrescription: (id: string) =>
    send<{ ok: boolean }>(`/admin/prescriptions/${id}`, {}, 'DELETE'),
  audit: () =>
    request<{ events: { _id: string; action: string; target: string; at: string }[] }>(
      '/admin/audit',
    ),
  patientHistory: (identifier: string) =>
    request<PatientHistoryData>(`/admin/patients/${encodeURIComponent(identifier)}/history`),
  addPatientNote: (identifier: string, text: string, patientName?: string) =>
    send<PatientClinicalNote>(`/admin/patients/${encodeURIComponent(identifier)}/notes`, {
      text,
      patientName,
    }),
  adjustPatientCredit: (
    identifier: string,
    body: { action: 'add' | 'deduct'; amount: number; note?: string; patientName?: string },
  ) =>
    send<{ creditBalance: number; creditHistory: PatientCreditTransaction[] }>(
      `/admin/patients/${encodeURIComponent(identifier)}/credit`,
      body,
      'POST',
    ),
  stories: () => request<{ stories: SuccessStory[] }>('/admin/stories'),
  saveStory: (s: Partial<SuccessStory> & { id?: string }) =>
    s.id
      ? send<{ story: SuccessStory }>(`/admin/stories/${s.id}`, s, 'PUT')
      : send<{ story: SuccessStory }>('/admin/stories', s, 'POST'),
  deleteStory: (id: string) => send<{ ok: boolean }>(`/admin/stories/${id}`, {}, 'DELETE'),
  uploadStoryImage: (dataUrl: string, filename?: string) =>
    send<{ url: string; name: string; size: number }>(
      '/admin/stories/upload',
      { dataUrl, filename },
      'POST',
    ),
  manual: (body: unknown, key: string) =>
    request('/admin/manual-booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify(body),
    }),
  // Device Sessions & Packages
  devicePackages: () => request<{ packages: DevicePackage[] }>('/admin/device-sessions/packages'),
  saveDevicePackage: (pkg: Partial<DevicePackage>) =>
    send<{ ok: boolean; package: DevicePackage }>('/admin/device-sessions/packages', pkg, 'POST'),
  updateDevicePackage: (id: string, pkg: Partial<DevicePackage>) =>
    send<{ ok: boolean; package: DevicePackage }>(
      `/admin/device-sessions/packages/${id}`,
      pkg,
      'PUT',
    ),
  deleteDevicePackage: (id: string) =>
    send<{ ok: boolean }>(`/admin/device-sessions/packages/${id}`, {}, 'DELETE'),
  deviceCourses: (params?: {
    search?: string;
    status?: string;
    paymentStatus?: string;
    packageId?: string;
  }) => {
    const sp = new URLSearchParams();
    if (params?.search) sp.set('search', params.search);
    if (params?.status) sp.set('status', params.status);
    if (params?.paymentStatus) sp.set('paymentStatus', params.paymentStatus);
    if (params?.packageId) sp.set('packageId', params.packageId);
    return request<{ courses: DeviceCourse[] }>('/admin/device-sessions/courses?' + sp.toString());
  },
  createDeviceCourse: (body: unknown) =>
    send<{ ok: boolean; course: DeviceCourse }>('/admin/device-sessions/courses', body, 'POST'),
  updateDeviceCourse: (id: string, body: unknown) =>
    send<{ ok: boolean; course: DeviceCourse }>(
      `/admin/device-sessions/courses/${id}`,
      body,
      'PUT',
    ),
  deleteDeviceCourse: (id: string) =>
    send<{ ok: boolean }>(`/admin/device-sessions/courses/${id}`, {}, 'DELETE'),
  attendDeviceSession: (
    id: string,
    body: {
      date?: string;
      time?: string;
      targetArea?: string;
      notes?: string;
      paidAmount?: number;
      paymentMethod?: string;
      recordedByName?: string;
    },
  ) =>
    send<{ ok: boolean; course: DeviceCourse }>(
      `/admin/device-sessions/courses/${id}/attend`,
      body,
      'POST',
    ),
  deleteDeviceSession: (courseId: string, sessionId: string) =>
    send<{ ok: boolean; course: DeviceCourse }>(
      `/admin/device-sessions/courses/${encodeURIComponent(courseId)}/sessions/${encodeURIComponent(sessionId)}`,
      {},
      'DELETE',
    ),
  recordDevicePayment: (
    id: string,
    body: {
      amount: number;
      date?: string;
      time?: string;
      method?: string;
      notes?: string;
      recordedByName?: string;
    },
  ) =>
    send<{ ok: boolean; course: DeviceCourse }>(
      `/admin/device-sessions/courses/${id}/payments`,
      body,
      'POST',
    ),
  deleteDevicePayment: (courseId: string, paymentId: string) =>
    send<{ ok: boolean; course: DeviceCourse }>(
      `/admin/device-sessions/courses/${encodeURIComponent(courseId)}/payments/${encodeURIComponent(paymentId)}`,
      {},
      'DELETE',
    ),
  deviceSessionsAnalytics: (range: 'today' | 'week' | 'month' | 'all' = 'month', date?: string) => {
    const sp = new URLSearchParams({ range });
    if (date) sp.set('date', date);
    return request<DeviceSessionsAnalytics>('/admin/device-sessions/analytics?' + sp.toString());
  },
};

export const publicApi = {
  stories: () => request<{ stories: SuccessStory[] }>('/stories'),
};

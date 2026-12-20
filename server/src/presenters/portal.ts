import type { PrescriptionPublic, NotificationPublic, Subscription } from '@future/shared';

interface UserFallback {
  name?: string;
  phone?: string;
}

function inferProgramIdFromTitle(title?: string): string {
  const t = (title || '').trim();
  if (!t) return 'monthly';
  if (t.includes('شهرية') || t.includes('متابعة شهر')) return 'monthly';
  if (t.includes('المرأة') || t.includes('الحمل')) return 'women';
  if (t.includes('إعادة')) return 'followup';
  return 'nutrition';
}

export function resolveSubscriptionSessions(s: any): {
  sessionsTotal: number;
  sessionsUsed: number;
} {
  const sessionsTotal =
    typeof s?.sessionsTotal === 'number'
      ? s.sessionsTotal
      : typeof s?.totalSessions === 'number'
        ? s.totalSessions
        : 4;
  const sessionsUsed =
    typeof s?.sessionsUsed === 'number'
      ? s.sessionsUsed
      : typeof s?.usedSessions === 'number'
        ? s.usedSessions
        : 0;
  return { sessionsTotal, sessionsUsed };
}

export const prescriptionPublic = (p: any, user?: UserFallback | null): PrescriptionPublic => ({
  id: String(p._id),
  userId: p.userId ? String(p.userId) : null,
  patientName: p.patientName || user?.name || 'مريض',
  patientPhone: p.patientPhone || user?.phone || '',
  date: p.date || (p.createdAt ? new Date(p.createdAt).toISOString().slice(0, 10) : ''),
  nextDate: p.nextDate || undefined,
  age: p.age || undefined,
  height: p.height || undefined,
  goal: p.goal || '',
  weight: p.weight || '',
  targetWeight: p.targetWeight || '',
  bodyFatPercent: p.bodyFatPercent || undefined,
  muscleMass: p.muscleMass || undefined,
  waterPercent: p.waterPercent || undefined,
  breakfast: p.breakfast || '',
  snack1: p.snack1 || '',
  lunch: p.lunch || '',
  snack2: p.snack2 || '',
  dinner: p.dinner || '',
  waterIntake: p.waterIntake || '',
  supplements: p.supplements || '',
  instructions: p.instructions || '',
  createdAt: p.createdAt ? new Date(p.createdAt).toISOString() : undefined,
});

export const inbodyPublic = (r: any, user?: UserFallback | null) => ({
  id: String(r._id),
  userId: r.userId ? String(r.userId) : null,
  patientName: r.patientName || user?.name || 'مريض',
  patientPhone: r.patientPhone || user?.phone || '',
  date: r.date || (r.createdAt ? new Date(r.createdAt).toISOString().slice(0, 10) : ''),
  weight: typeof r.weight === 'number' ? r.weight : typeof r.weightKg === 'number' ? r.weightKg : 0,
  bodyFatPercent: r.bodyFatPercent,
  muscleMass: r.muscleMass ?? r.muscleMassKg,
  waterPercent: r.waterPercent,
  visceralFat: r.visceralFat,
  waistCm: r.waistCm,
  doctorNotes: r.doctorNotes ?? r.notes,
  isPaid: Boolean(r.isPaid),
  feeAmount: r.isPaid && typeof r.feeAmount === 'number' ? r.feeAmount : 0,
  ...(r.recordedByName ? { recordedByName: r.recordedByName } : {}),
  createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : new Date().toISOString(),
});

export function resolveSubscriptionPayment(s: any): {
  paymentMode: 'per_session' | 'upfront';
  perSessionPrice: number;
} {
  const paymentMode: 'per_session' | 'upfront' =
    s?.paymentMode === 'per_session' ? 'per_session' : 'upfront';
  if (paymentMode !== 'per_session') {
    return { paymentMode, perSessionPrice: 0 };
  }
  const { sessionsTotal } = resolveSubscriptionSessions(s);
  const total = typeof s?.price === 'number' && s.price >= 0 ? s.price : 280;
  const perSessionPrice = Math.round((total / Math.max(1, sessionsTotal)) * 100) / 100;
  return { paymentMode, perSessionPrice };
}

export const subscriptionPublic = (
  s: any,
  admin = false,
  user?: UserFallback | null,
): Subscription => {
  const { sessionsTotal, sessionsUsed } = resolveSubscriptionSessions(s);
  const { paymentMode, perSessionPrice } = resolveSubscriptionPayment(s);
  const phone = s.phone || s.patientPhone || user?.phone || '';
  return {
    id: String(s._id),
    reference: s.reference || '',
    userId: s.userId ? String(s.userId) : null,
    name: s.name || s.patientName || user?.name || 'عميل',
    ...(admin ? { phone, notes: s.notes || '' } : {}),
    programId: s.programId || inferProgramIdFromTitle(s.programTitle),
    programTitle: s.programTitle || 'برنامج متابعة',
    price: typeof s.price === 'number' ? s.price : (s.price ?? null),
    sessionsTotal,
    sessionsUsed,
    startDate: s.startDate || '',
    endDate: s.endDate || '',
    status: s.status || 'active',
    paymentMode,
    perSessionPrice,
    ...(s.recordedByName ? { recordedByName: s.recordedByName } : {}),
  };
};

export function interestPublic(s: any, admin = false) {
  return {
    id: String(s._id),
    reference: s.reference || '',
    programId: s.programId || s.serviceId || '',
    programTitle: s.programTitle || s.serviceTitle || '',
    userId: s.userId ? String(s.userId) : null,
    name: s.name || 'عميل',
    ...(admin ? { phone: s.phone || '' } : {}),
    priceSnapshot: s.priceSnapshot ?? null,
    status: s.status || 'new',
    createdAt: s.createdAt ? new Date(s.createdAt).toISOString() : new Date().toISOString(),
  };
}

export const patientNotePublic = (n: any) => ({
  id: String(n._id),
  userId: n.userId ? String(n.userId) : null,
  patientPhone: n.patientPhone,
  patientName: n.patientName || '',
  text: n.text,
  authorName: n.authorName || 'طبيبة المركز',
  createdAt: new Date(n.createdAt).toISOString(),
});

export const notificationPublic = (n: any): NotificationPublic => ({
  id: String(n._id),
  userId: n.userId ? String(n.userId) : null,
  patientPhone: n.patientPhone,
  type: n.type || 'system',
  title: n.title,
  body: n.body,
  link: n.link || '/account',
  read: Boolean(n.read),
  createdAt: n.createdAt ? new Date(n.createdAt).toISOString() : new Date().toISOString(),
});

export const storyPublic = (s: any) => ({
  id: String(s._id),
  name: s.name,
  title: s.title,
  age: s.age || undefined,
  category: s.category,
  weightLostKg: s.weightLostKg,
  durationMonths: s.durationMonths || undefined,
  durationText: s.durationText,
  beforeWeight: s.beforeWeight || undefined,
  afterWeight: s.afterWeight || undefined,
  programTitle: s.programTitle,
  quote: s.quote,
  details: s.details || '',
  imageUrl: s.imageUrl || undefined,
  detailsImageUrl: s.detailsImageUrl || undefined,
  beforeImageUrl: s.beforeImageUrl || undefined,
  afterImageUrl: s.afterImageUrl || undefined,
  additionalImages: Array.isArray(s.additionalImages) ? s.additionalImages : [],
  storyType: s.storyType || 'transformation',
  verified: s.verified !== false,
  featured: Boolean(s.featured),
  published: Boolean(s.published),
  order: s.order || 0,
  createdAt: s.createdAt ? new Date(s.createdAt).toISOString() : undefined,
});

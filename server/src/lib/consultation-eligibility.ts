import mongoose, { type ClientSession } from 'mongoose';
import { DateTime } from 'luxon';
import { Appointment } from '../models/appointment.model.js';
import { User } from '../models/user.model.js';
import { ApiError } from './api-error.js';

export const FOLLOWUP_WINDOW_DAYS = 30;

export function extractPhoneVariants(raw?: string | null): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const digits = trimmed.replace(/\D/g, '');
  const set = new Set<string>([trimmed]);
  if (digits.length >= 8) {
    const withoutCountry = digits.startsWith('20') ? digits.slice(2) : digits;
    const stripped = withoutCountry.replace(/^0+/, '');
    set.add('0' + stripped);
    set.add('+20' + stripped);
    set.add(withoutCountry);
    set.add(digits);
  }
  return Array.from(set);
}

export function calculateRelativeArabic(diffDays: number): string {
  if (diffDays === 0) return 'اليوم';
  if (diffDays === -1) return 'غداً';
  if (diffDays === -2) return 'بعد يومين';
  if (diffDays < 0) return `بعد ${Math.abs(diffDays)} أيام`;
  if (diffDays === 1) return 'أمس';
  if (diffDays < 7) return `منذ ${diffDays} أيام`;
  if (diffDays < 14) return 'منذ أسبوع';
  if (diffDays < 30) return `منذ ${Math.floor(diffDays / 7)} أسابيع`;
  if (diffDays < 60) return 'منذ شهر';
  if (diffDays < 365) return `منذ ${Math.floor(diffDays / 30)} أشهر`;
  return 'منذ أكثر من سنة';
}

export function cairoTodayIso(): string {
  return (
    DateTime.now().setZone('Africa/Cairo').toISODate() || new Date().toISOString().slice(0, 10)
  );
}

export function diffIsoDays(laterDateIso: string, earlierDateIso: string): number {
  const aMs = new Date(laterDateIso + 'T00:00:00Z').getTime();
  const bMs = new Date(earlierDateIso + 'T00:00:00Z').getTime();
  return Math.floor((aMs - bMs) / (1000 * 60 * 60 * 24));
}

export interface VisitHistorySummaryItem {
  reference: string;
  date: string;
  time: string;
  serviceId: string;
  serviceTitle: string;
  status: string;
  price: number | null;
  daysAgo: number;
  humanRelative: string;
}

export interface EvaluatedEligibility {
  hasPreviousVisit: boolean;
  latestAny: VisitHistorySummaryItem | null;
  latestPrimary: VisitHistorySummaryItem | null;
  isConsultationValid: boolean;
  isUpcomingPrimary: boolean;
  daysRemaining: number;
  daysAgo: number;
  suggestedServiceId: 'followup' | 'nutrition';
  humanLabel: string;
}

/**
 * Evaluates follow-up eligibility against the patient's latest confirmed/completed visit (any service).
 * Any visit within the last 30 days keeps the follow-up window open; if > 30 days have passed
 * since the latest appointment, the patient must book a new primary exam first.
 * If the patient only has an upcoming booked visit (date > referenceDateIso), follow-up
 * stays open for scheduling starting from that visit date (+30 days) without false expiry.
 */
export function evaluateConsultationEligibility(
  historyNewestFirst: VisitHistorySummaryItem[],
  referenceDateIso: string,
): EvaluatedEligibility {
  const latestAny = historyNewestFirst[0] ?? null;
  if (!latestAny) {
    // Allow follow-up booking when no prior visit is recorded yet (e.g. existing clinic
    // patients transitioning onto the system); once a visit is recorded, the 30-day lock applies.
    return {
      hasPreviousVisit: false,
      latestAny: null,
      latestPrimary: null,
      isConsultationValid: true,
      isUpcomingPrimary: false,
      daysRemaining: FOLLOWUP_WINDOW_DAYS,
      daysAgo: 0,
      suggestedServiceId: 'nutrition',
      humanLabel: 'متاح الكشف والإعادة (تبدأ الـ 30 يوماً بعد الزيارة)',
    };
  }

  // Prefer the latest appointment on or before referenceDateIso; fallback to upcoming appointment
  const latestAnchor = historyNewestFirst.find((v) => v.date <= referenceDateIso) || latestAny;

  const diffFromLatest = diffIsoDays(referenceDateIso, latestAnchor.date);
  const isUpcomingPrimary = diffFromLatest < 0;
  const isConsultationValid = isUpcomingPrimary || diffFromLatest <= FOLLOWUP_WINDOW_DAYS;
  const daysRemaining = isUpcomingPrimary
    ? FOLLOWUP_WINDOW_DAYS
    : isConsultationValid
      ? Math.max(0, FOLLOWUP_WINDOW_DAYS - diffFromLatest)
      : 0;
  const effectiveDaysAgo = Math.max(0, diffFromLatest);
  const relLabel = calculateRelativeArabic(diffFromLatest);

  return {
    hasPreviousVisit: true,
    latestAny,
    latestPrimary: latestAnchor,
    isConsultationValid,
    isUpcomingPrimary,
    daysRemaining,
    daysAgo: effectiveDaysAgo,
    suggestedServiceId: isConsultationValid ? 'followup' : 'nutrition',
    humanLabel: `${relLabel} (${latestAnchor.date})`,
  };
}

/**
 * Enforces the strict 30-day rule on booking creation when serviceId === 'followup':
 * at least one confirmed/completed appointment must exist on or before params.date,
 * and the latest one must be within 30 days of params.date.
 */
export async function assertFollowupAllowed(
  session: ClientSession,
  params: { serviceId: string; date: string; userId?: string; phone: string },
): Promise<void> {
  if (params.serviceId !== 'followup') return;

  const phoneVariants = extractPhoneVariants(params.phone);
  let matchedUserId = params.userId;

  if (!matchedUserId && phoneVariants.length > 0) {
    const matchedUser = await User.findOne({ phone: { $in: phoneVariants }, role: 'patient' })
      .select('_id')
      .session(session)
      .lean();
    if (matchedUser) matchedUserId = String(matchedUser._id);
  }

  const criteria: Record<string, unknown>[] = [];
  if (matchedUserId && mongoose.Types.ObjectId.isValid(matchedUserId)) {
    criteria.push({ userId: new mongoose.Types.ObjectId(matchedUserId) });
  }
  if (phoneVariants.length > 0) {
    criteria.push({ phone: { $in: phoneVariants } });
    criteria.push({ whatsapp: { $in: phoneVariants } });
  }

  const latestVisit =
    criteria.length > 0
      ? await Appointment.findOne({
          $or: criteria,
          status: { $in: ['confirmed', 'completed'] },
          date: { $lte: params.date },
        })
          .sort({ date: -1, time: -1 })
          .select('date serviceId')
          .session(session)
          .lean()
      : null;

  if (!latestVisit) {
    // Open follow-up for patients with no recorded visits yet (legacy clinic onboarding);
    // once any visit is logged, the strict 30-day window enforces conversion back to primary exam.
    return;
  }

  const diffDays = diffIsoDays(params.date, latestVisit.date);
  if (diffDays > FOLLOWUP_WINDOW_DAYS) {
    throw new ApiError(
      400,
      'FOLLOWUP_EXPIRED',
      `انتهت مهلة الـ 30 يوماً لإعادة الكشف (آخر موعد كان بتاريخ ${latestVisit.date} منذ ${diffDays} يوماً). يلزم حجز «كشف واستشارة بالعيادة» من جديد.`,
    );
  }
}

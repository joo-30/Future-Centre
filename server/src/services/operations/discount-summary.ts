import type { ReportDiscountItem } from '@future/shared';
import { ServiceModel } from '../../models/service.model.js';

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function loadServiceCatalogPriceMap(): Promise<Map<string, number>> {
  const services = await ServiceModel.find({}).select('id price').lean();
  const map = new Map<string, number>();
  for (const s of services) {
    if (s.id && typeof s.price === 'number') {
      map.set(s.id, s.price);
    }
  }
  return map;
}

export function resolveAppointmentDiscount(
  a: { serviceId?: string; price?: number | null; subscriptionId?: unknown },
  servicePriceMap: Map<string, number>,
): {
  paidPrice: number;
  originalPrice: number;
  discountAmount: number;
  isSubscriptionCovered: boolean;
} {
  const paidPrice = typeof a.price === 'number' ? a.price : 0;
  const isSubscriptionCovered = Boolean(a.subscriptionId);
  if (isSubscriptionCovered || !a.serviceId) {
    return { paidPrice, originalPrice: paidPrice, discountAmount: 0, isSubscriptionCovered };
  }
  const catalogPrice = servicePriceMap.get(a.serviceId);
  if (typeof catalogPrice !== 'number' || catalogPrice <= 0) {
    return { paidPrice, originalPrice: paidPrice, discountAmount: 0, isSubscriptionCovered: false };
  }
  const discountAmount = paidPrice < catalogPrice ? roundMoney(catalogPrice - paidPrice) : 0;
  return {
    paidPrice,
    originalPrice: catalogPrice,
    discountAmount,
    isSubscriptionCovered: false,
  };
}

/**
 * Summarizes realized discounts & free consultations/subscriptions (excluding subscription-covered
 * follow-up sessions whose fee already lives on the parent subscription).
 */
export function summarizeReportDiscounts(params: {
  completedAppts: Array<{
    reference: string;
    date: string;
    name: string;
    serviceId?: string;
    serviceTitle?: string;
    price?: number | null;
    subscriptionId?: unknown;
    recordedByName?: string;
  }>;
  subscriptions: Array<{
    reference?: string;
    startDate?: string;
    name?: string;
    patientName?: string;
    programId?: string;
    programTitle?: string;
    price?: number | null;
    recordedByName?: string;
  }>;
  servicePriceMap: Map<string, number>;
}): {
  freeVisitsCount: number;
  discountedVisitsCount: number;
  totalDiscountsAmount: number;
  discountsList: ReportDiscountItem[];
} {
  const { completedAppts, subscriptions, servicePriceMap } = params;
  const discountsList: ReportDiscountItem[] = [];
  let freeVisitsCount = 0;
  let discountedVisitsCount = 0;
  let totalDiscountsAmount = 0;

  for (const a of completedAppts) {
    if (a.subscriptionId) continue;
    if (typeof a.price !== 'number') continue;
    const { paidPrice, originalPrice, discountAmount } = resolveAppointmentDiscount(
      a,
      servicePriceMap,
    );
    if (discountAmount <= 0) continue;

    const kind = paidPrice === 0 ? 'free' : 'discount';
    if (kind === 'free') freeVisitsCount++;
    else discountedVisitsCount++;
    totalDiscountsAmount = roundMoney(totalDiscountsAmount + discountAmount);

    discountsList.push({
      reference: a.reference,
      date: a.date,
      patientName: a.name || 'مريض',
      serviceTitle: a.serviceTitle || 'كشف بالعيادة',
      originalPrice,
      paidPrice,
      discountAmount,
      kind,
      isSubscription: false,
      recordedByName: a.recordedByName || undefined,
    });
  }

  for (const s of subscriptions) {
    if (typeof s.price !== 'number') continue;
    const title = String(s.programTitle || '');
    const inferredProgramId =
      s.programId ||
      (title.includes('شهرية') || title.includes('متابعة شهر') ? 'monthly' : undefined);
    if (!inferredProgramId) continue;
    const catalogPrice = servicePriceMap.get(inferredProgramId);
    if (typeof catalogPrice !== 'number' || catalogPrice <= 0 || s.price >= catalogPrice) {
      continue;
    }

    const discountAmount = roundMoney(catalogPrice - s.price);
    const kind = s.price === 0 ? 'free' : 'discount';
    if (kind === 'free') freeVisitsCount++;
    else discountedVisitsCount++;
    totalDiscountsAmount = roundMoney(totalDiscountsAmount + discountAmount);

    discountsList.push({
      reference: s.reference || '',
      date: s.startDate || '',
      patientName: s.name || s.patientName || 'مشترك',
      serviceTitle: s.programTitle || 'برنامج متابعة شهرية',
      originalPrice: catalogPrice,
      paidPrice: s.price,
      discountAmount,
      kind,
      isSubscription: true,
      recordedByName: s.recordedByName || undefined,
    });
  }

  discountsList.sort((a, b) => a.date.localeCompare(b.date));

  return {
    freeVisitsCount,
    discountedVisitsCount,
    totalDiscountsAmount,
    discountsList,
  };
}

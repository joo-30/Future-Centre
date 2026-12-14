import type { DeviceCourse } from '@future/shared';
import { extractPhoneVariants } from '../lib/consultation-eligibility.js';
import type { DeviceCourseRecord } from '../models/device-course.model.js';
import { resolvePatientFileNumbers } from '../services/patients/patient-file.service.js';

export function coursePublic(
  doc: DeviceCourseRecord,
  patientFileNumber: number | null = null,
): DeviceCourse {
  return {
    id: doc._id.toString(),
    reference: doc.reference,
    patientId: doc.patientId ? doc.patientId.toString() : null,
    patientFileNumber,
    patientName: doc.patientName,
    patientPhone: doc.patientPhone,
    patientAge: typeof doc.patientAge === 'number' ? doc.patientAge : null,
    packageId: doc.packageId,
    packageTitle: doc.packageTitle,
    deviceType: doc.deviceType,
    basePrice: doc.basePrice,
    discount: doc.discount,
    finalPrice: doc.finalPrice,
    paidAmount: doc.paidAmount,
    remainingAmount: doc.remainingAmount,
    totalSessions: doc.totalSessions,
    completedSessions: doc.completedSessions,
    status: doc.status,
    paymentStatus: doc.paymentStatus,
    startDate: doc.startDate,
    expiryDate: doc.expiryDate || '',
    notes: doc.notes || '',
    recordedByName: doc.recordedByName || '',
    payments: (doc.payments || []).map((p) => ({
      id: p._id.toString(),
      date: p.date,
      time: p.time || '',
      amount: p.amount,
      sessionNumber: p.sessionNumber || 0,
      method: p.method || 'cash',
      notes: p.notes || '',
      recordedByName: p.recordedByName || '',
      createdAt: p.createdAt ? p.createdAt.toISOString() : undefined,
    })),
    sessionsLog: (doc.sessionsLog || []).map((s) => ({
      id: s._id.toString(),
      sessionNumber: s.sessionNumber,
      date: s.date,
      time: s.time || '',
      targetArea: s.targetArea || '',
      notes: s.notes || '',
      paidAmount: s.paidAmount || 0,
      recordedByName: s.recordedByName || '',
      createdAt: s.createdAt ? s.createdAt.toISOString() : undefined,
    })),
    createdAt: (doc as unknown as { createdAt?: Date }).createdAt?.toISOString?.() || '',
    updatedAt: (doc as unknown as { updatedAt?: Date }).updatedAt?.toISOString?.() || '',
  };
}

export async function coursesPublicWithFiles(docs: DeviceCourseRecord[]): Promise<DeviceCourse[]> {
  if (docs.length === 0) return [];
  const { byUserId, byPhone } = await resolvePatientFileNumbers(docs);
  return docs.map((doc) => {
    let fileNum: number | null = null;
    if (doc.patientId) {
      fileNum = byUserId.get(String(doc.patientId)) ?? null;
    }
    if (fileNum === null && doc.patientPhone) {
      for (const pv of extractPhoneVariants(doc.patientPhone)) {
        const hit = byPhone.get(pv);
        if (typeof hit === 'number') {
          fileNum = hit;
          break;
        }
      }
    }
    return coursePublic(doc, fileNum);
  });
}

export async function singleCoursePublicWithFile(doc: DeviceCourseRecord): Promise<DeviceCourse> {
  const [mapped] = await coursesPublicWithFiles([doc]);
  return mapped;
}

import type { EndOfDayReport } from '@future/shared';
import mongoose, { Schema } from 'mongoose';
import { schemaOptions } from './options.js';

export interface DailyReportRecord
  extends Omit<EndOfDayReport, 'appointmentsList' | 'unresolvedAppointments'> {
  _id: mongoose.Types.ObjectId;
  finalizedBy?: mongoose.Types.ObjectId | null;
  finalizedAt?: Date | null;
  reportData: EndOfDayReport;
  createdAt: Date;
  updatedAt: Date;
}

const dailyReportSchema = new Schema<DailyReportRecord>(
  {
    date: { type: String, required: true, unique: true, index: true },
    status: { type: String, enum: ['draft', 'final'], default: 'draft', index: true },
    clinicName: { type: String, default: 'مركز المستقبل للتغذية العلاجية والتخسيس' },
    doctorName: { type: String, default: 'د. رنا ياسر الشوري' },
    receptionistName: { type: String, default: 'طاقم الاستقبال' },
    summaryNotes: { type: String, default: '' },
    finalizedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    finalizedAt: { type: Date, default: null },
    reportData: { type: Schema.Types.Mixed, required: true },
  },
  schemaOptions,
);

dailyReportSchema.index({ date: -1 });

export const DailyReport = mongoose.model<DailyReportRecord>('DailyReport', dailyReportSchema);

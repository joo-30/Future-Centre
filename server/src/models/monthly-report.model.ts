import type { MonthlyReport } from '@future/shared';
import mongoose, { Schema } from 'mongoose';
import { schemaOptions } from './options.js';

export interface MonthlyReportRecord {
  _id: mongoose.Types.ObjectId;
  month: string; // YYYY-MM
  status: 'draft' | 'final';
  clinicName: string;
  doctorName: string;
  summaryNotes: string;
  finalizedBy?: mongoose.Types.ObjectId | null;
  finalizedByName?: string;
  finalizedAt?: Date | null;
  reportData: MonthlyReport;
  createdAt: Date;
  updatedAt: Date;
}

const monthlyReportSchema = new Schema<MonthlyReportRecord>(
  {
    month: { type: String, required: true, unique: true, index: true },
    status: { type: String, enum: ['draft', 'final'], default: 'draft', index: true },
    clinicName: { type: String, default: 'مركز المستقبل للتغذية العلاجية والتخسيس' },
    doctorName: { type: String, default: 'د. رنا ياسر الشوري' },
    summaryNotes: { type: String, default: '' },
    finalizedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    finalizedByName: { type: String, default: '' },
    finalizedAt: { type: Date, default: null },
    reportData: { type: Schema.Types.Mixed, required: true },
  },
  schemaOptions,
);

monthlyReportSchema.index({ month: -1 });

export const MonthlyReportModel = mongoose.model<MonthlyReportRecord>(
  'MonthlyReport',
  monthlyReportSchema,
);

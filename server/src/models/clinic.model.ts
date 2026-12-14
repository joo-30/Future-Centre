import type { DayHours } from '@future/shared';
import mongoose, { Schema } from 'mongoose';
import { schemaOptions } from './options.js';

export interface ClinicRecord {
  key: string;
  name: string;
  subtitle: string;
  phones: string[];
  whatsapp: string;
  address: string;
  city: string;
  timezone: string;
  demoSchedule: boolean;
  demoPrices: boolean;
  zakatEnabled?: boolean;
  zakatPerCase?: number;
  safetyBufferMinutes?: number;
  hours: DayHours[];
  blocks: { date: string; start: string; end: string; reason: string }[];
  dailyLimit?: {
    enabled: boolean;
    showToPatients?: boolean;
    maxPatients: number;
    slotCapacity?: number;
    slotIntervalMinutes?: number;
    weekdayLimits?: Record<string, number>;
    dateOverrides?: Record<string, number>;
    closedMessage?: string;
  };
  revision: number;
  staffNames?: string[];
}

const hoursSchema = new Schema<DayHours>(
  {
    weekday: { type: Number, required: true },
    open: { type: Boolean, required: true },
    start: { type: String, required: true },
    end: { type: String, required: true },
    breaks: [new Schema({ start: String, end: String }, { _id: false })],
  },
  { _id: false },
);

const blockSchema = new Schema<ClinicRecord['blocks'][number]>(
  { date: String, start: String, end: String, reason: String },
  { _id: false },
);

export const Clinic = mongoose.model<ClinicRecord>(
  'Clinic',
  new Schema<ClinicRecord>(
    {
      key: { type: String, unique: true, required: true },
      name: String,
      subtitle: String,
      phones: [String],
      whatsapp: String,
      address: String,
      city: String,
      timezone: String,
      demoSchedule: Boolean,
      demoPrices: Boolean,
      zakatEnabled: { type: Boolean, default: true },
      zakatPerCase: { type: Number, default: 5, min: 0 },
      safetyBufferMinutes: { type: Number, default: 0 },
      hours: { type: [hoursSchema], required: true },
      blocks: { type: [blockSchema], default: [] },
      dailyLimit: {
        enabled: { type: Boolean, default: false },
        showToPatients: { type: Boolean, default: true },
        maxPatients: { type: Number, default: 20 },
        slotCapacity: { type: Number, default: 1 },
        slotIntervalMinutes: { type: Number, default: 30 },
        weekdayLimits: { type: Map, of: Number, default: {} },
        dateOverrides: { type: Map, of: Number, default: {} },
        closedMessage: {
          type: String,
          default:
            'عفواً، اكتمل الحد الأقصى للحجوزات لهذا اليوم لضمان أعلى جودة رعاية لكل مريض. يُرجى اختيار موعد في يوم آخر.',
        },
      },
      revision: { type: Number, default: 0 },
      staffNames: { type: [String], default: [] },
    },
    schemaOptions,
  ),
);

import type { DoctorPauseReason } from '@future/shared';
import mongoose, { Schema } from 'mongoose';
import { schemaOptions } from './options.js';

export interface DoctorPauseSubRecord {
  _id: mongoose.Types.ObjectId;
  startedAt: Date;
  endedAt?: Date | null;
  durationMinutes?: number | null;
  reason: DoctorPauseReason;
  notes?: string;
}

export interface DoctorShiftRecord {
  _id: mongoose.Types.ObjectId;
  date: string; // YYYY-MM-DD
  doctorName: string;
  doctorId?: mongoose.Types.ObjectId | null;
  dayOpenedAt?: Date | null;
  startedAt?: Date | null;
  endedAt?: Date | null;
  isPaused: boolean;
  currentPauseStartedAt?: Date | null;
  currentPauseReason?: DoctorPauseReason | null;
  currentPauseNotes?: string;
  pauses: DoctorPauseSubRecord[];
  totalPausedMinutes: number;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const pauseSchema = new Schema<DoctorPauseSubRecord>(
  {
    startedAt: { type: Date, required: true },
    endedAt: { type: Date, default: null },
    durationMinutes: { type: Number, default: null },
    reason: {
      type: String,
      enum: ['phone_call', 'emergency', 'break', 'other'],
      default: 'break',
    },
    notes: { type: String, default: '' },
  },
  { _id: true },
);

const doctorShiftSchema = new Schema<DoctorShiftRecord>(
  {
    date: { type: String, required: true, unique: true, index: true },
    doctorName: { type: String, default: 'د. رنا ياسر الشوري' },
    doctorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    dayOpenedAt: { type: Date, default: null },
    startedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
    isPaused: { type: Boolean, default: false },
    currentPauseStartedAt: { type: Date, default: null },
    currentPauseReason: {
      type: String,
      enum: ['phone_call', 'emergency', 'break', 'other', null],
      default: null,
    },
    currentPauseNotes: { type: String, default: '' },
    pauses: { type: [pauseSchema], default: [] },
    totalPausedMinutes: { type: Number, default: 0 },
    notes: { type: String, default: '' },
  },
  schemaOptions,
);

doctorShiftSchema.index({ date: -1 });

export const DoctorShift = mongoose.model<DoctorShiftRecord>('DoctorShift', doctorShiftSchema);

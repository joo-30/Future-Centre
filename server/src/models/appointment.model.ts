import type {
  AppointmentDriftAnalysis,
  AppointmentStatus,
  BookingSource,
  ConsultationChannel,
  OnlineConsultationDetails,
} from '@future/shared';
import mongoose, { Schema } from 'mongoose';
import { schemaOptions } from './options.js';

export interface AppointmentRecord {
  _id: mongoose.Types.ObjectId;
  reference: string;
  userId: mongoose.Types.ObjectId | null;
  idempotencyHash: string;
  payloadHash: string;
  tokenHash: string;
  serviceId: string;
  serviceTitle: string;
  duration: number;
  plannedDurationMinutes?: number;
  safetyBufferMinutes?: number;
  bookedDurationMinutes?: number;
  bookingSource?: BookingSource;
  overlapOverridden?: boolean;
  turnNumber?: number | null;
  turnSpan?: number;
  isQueueOnly?: boolean;
  price: number | null;
  name: string;
  phone: string;
  whatsapp: string;
  date: string;
  time: string;
  startMinute: number;
  endMinute: number;
  status: AppointmentStatus;
  holdUntil: Date | null;
  arrivedAt?: Date | null;
  sessionStartedAt?: Date | null;
  sessionEndedAt?: Date | null;
  actualDurationMinutes?: number | null;
  queueOrder?: number | null;
  driftAnalysis?: AppointmentDriftAnalysis | null;
  channel?: ConsultationChannel;
  onlineDetails?: OnlineConsultationDetails | null;
  age?: number | null;
  recordedByName?: string;
  subscriptionId?: mongoose.Types.ObjectId | null;
  subscriptionSessionNumber?: number | null;
  subscriptionTitle?: string;
  creditUsed?: number;
  creditAdded?: number;
  history: { status: AppointmentStatus; at: Date; message: string; actor: string }[];
  reschedule: { date: string; time: string; requestedAt: Date } | null;
  createdAt: Date;
  updatedAt: Date;
}

const historySchema = new Schema<AppointmentRecord['history'][number]>(
  { status: String, at: Date, message: String, actor: String },
  { _id: false },
);

const rescheduleEntry = new Schema(
  { date: String, time: String, requestedAt: Date },
  { _id: false },
);

const apptSchema = new Schema<AppointmentRecord>(
  {
    reference: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, default: null, index: true },
    idempotencyHash: { type: String, required: true, unique: true, select: false },
    payloadHash: { type: String, required: true, select: false },
    tokenHash: { type: String, required: true, unique: true, select: false },
    serviceId: String,
    serviceTitle: String,
    duration: Number,
    plannedDurationMinutes: { type: Number, default: null },
    safetyBufferMinutes: { type: Number, default: 0 },
    bookedDurationMinutes: { type: Number, default: null },
    bookingSource: { type: String, enum: ['website', 'admin'], default: 'website', index: true },
    overlapOverridden: { type: Boolean, default: false },
    turnNumber: { type: Number, default: null },
    turnSpan: { type: Number, default: 1 },
    isQueueOnly: { type: Boolean, default: false },
    price: Number,
    name: String,
    phone: { type: String, select: false },
    whatsapp: { type: String, select: false },
    date: { type: String, index: true },
    time: String,
    startMinute: Number,
    endMinute: Number,
    status: { type: String, index: true },
    holdUntil: Date,
    arrivedAt: { type: Date, default: null },
    sessionStartedAt: { type: Date, default: null },
    sessionEndedAt: { type: Date, default: null },
    actualDurationMinutes: { type: Number, default: null },
    queueOrder: { type: Number, default: null },
    driftAnalysis: { type: Schema.Types.Mixed, default: null },
    channel: { type: String, enum: ['clinic', 'online'], default: 'clinic', index: true },
    onlineDetails: { type: Schema.Types.Mixed, default: null },
    age: { type: Number, default: null },
    recordedByName: { type: String, trim: true, default: '' },
    subscriptionId: { type: Schema.Types.ObjectId, default: null, index: true },
    subscriptionSessionNumber: { type: Number, default: null },
    subscriptionTitle: { type: String, trim: true, default: '' },
    creditUsed: { type: Number, default: 0 },
    creditAdded: { type: Number, default: 0 },
    history: { type: [historySchema], default: [] },
    reschedule: { type: rescheduleEntry, default: null },
  },
  schemaOptions,
);

export const Appointment = mongoose.model<AppointmentRecord>('Appointment', apptSchema);

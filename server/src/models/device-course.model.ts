import mongoose, { Schema } from 'mongoose';
import { schemaOptions } from './options.js';

export interface DevicePaymentRecordDoc {
  _id: mongoose.Types.ObjectId;
  date: string;
  time?: string;
  amount: number;
  sessionNumber?: number;
  method: 'cash' | 'vodafone_cash' | 'card' | 'instapay' | 'other';
  notes?: string;
  recordedByName?: string;
  createdAt: Date;
}

export interface DeviceSessionAttendanceRecordDoc {
  _id: mongoose.Types.ObjectId;
  sessionNumber: number;
  date: string;
  time?: string;
  targetArea?: string;
  notes?: string;
  paidAmount: number;
  recordedByName?: string;
  createdAt: Date;
}

export interface DeviceCourseRecord {
  _id: mongoose.Types.ObjectId;
  reference: string;
  patientId: mongoose.Types.ObjectId | null;
  patientName: string;
  patientPhone: string;
  patientAge?: number | null;
  packageId: string;
  packageTitle: string;
  deviceType: string;
  basePrice: number;
  discount: number;
  finalPrice: number;
  paidAmount: number;
  remainingAmount: number;
  totalSessions: number;
  completedSessions: number;
  status: 'active' | 'completed' | 'paused' | 'cancelled';
  paymentStatus: 'unpaid' | 'partially_paid' | 'paid_in_full';
  startDate: string;
  expiryDate?: string;
  notes: string;
  recordedByName?: string;
  payments: DevicePaymentRecordDoc[];
  sessionsLog: DeviceSessionAttendanceRecordDoc[];
}

const paymentSubSchema = new Schema<DevicePaymentRecordDoc>(
  {
    date: { type: String, required: true },
    time: { type: String, default: '' },
    amount: { type: Number, required: true },
    sessionNumber: { type: Number, default: 0 },
    method: {
      type: String,
      enum: ['cash', 'vodafone_cash', 'card', 'instapay', 'other'],
      default: 'cash',
    },
    notes: { type: String, default: '' },
    recordedByName: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const sessionAttendanceSubSchema = new Schema<DeviceSessionAttendanceRecordDoc>(
  {
    sessionNumber: { type: Number, required: true },
    date: { type: String, required: true },
    time: { type: String, default: '' },
    targetArea: { type: String, default: '' },
    notes: { type: String, default: '' },
    paidAmount: { type: Number, default: 0 },
    recordedByName: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const deviceCourseSchema = new Schema<DeviceCourseRecord>(
  {
    reference: { type: String, required: true, unique: true },
    patientId: { type: Schema.Types.ObjectId, default: null, index: true },
    patientName: { type: String, required: true },
    patientPhone: { type: String, required: true },
    patientAge: { type: Number, default: null },
    packageId: { type: String, required: true },
    packageTitle: { type: String, required: true },
    deviceType: { type: String, default: '' },
    basePrice: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    finalPrice: { type: Number, required: true },
    paidAmount: { type: Number, default: 0 },
    remainingAmount: { type: Number, default: 0 },
    totalSessions: { type: Number, default: 5 },
    completedSessions: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['active', 'completed', 'paused', 'cancelled'],
      default: 'active',
    },
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'partially_paid', 'paid_in_full'],
      default: 'unpaid',
    },
    startDate: { type: String, required: true },
    expiryDate: { type: String, default: '' },
    notes: { type: String, default: '' },
    recordedByName: { type: String, default: '' },
    payments: [paymentSubSchema],
    sessionsLog: [sessionAttendanceSubSchema],
  },
  schemaOptions,
);

deviceCourseSchema.index({ createdAt: -1 });
deviceCourseSchema.index({ patientPhone: 1 });
deviceCourseSchema.index({ status: 1 });
deviceCourseSchema.index({ 'payments.date': 1 });

export const DeviceCourseModel = mongoose.model<DeviceCourseRecord>(
  'DeviceCourse',
  deviceCourseSchema,
);

import mongoose, { Schema } from 'mongoose';
import { schemaOptions } from './options.js';

export interface InBodyPaymentRecord {
  _id: mongoose.Types.ObjectId;
  date: string;
  amount: number;
  patientName: string;
  notes: string;
  recordedByName: string;
  createdAt: Date;
  updatedAt: Date;
}

const inbodyPaymentSchema = new Schema<InBodyPaymentRecord>(
  {
    date: { type: String, required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    patientName: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
    recordedByName: { type: String, trim: true, default: '' },
  },
  schemaOptions,
);

inbodyPaymentSchema.index({ date: -1, createdAt: -1 });

export const InBodyPayment = mongoose.model<InBodyPaymentRecord>(
  'InBodyPayment',
  inbodyPaymentSchema,
);

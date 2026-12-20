import mongoose, { Schema } from 'mongoose';
import { schemaOptions } from './options.js';

export interface PatientCreditEntry {
  _id?: mongoose.Types.ObjectId;
  type: 'add' | 'deduct';
  amount: number;
  balanceAfter: number;
  note: string;
  date: string;
  appointmentRef?: string;
  actorName?: string;
  createdAt: Date;
}

export interface PatientCreditRecord {
  _id: mongoose.Types.ObjectId;
  phoneKey: string;
  userId?: mongoose.Types.ObjectId | null;
  patientName: string;
  balance: number;
  history: PatientCreditEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const creditEntrySchema = new Schema<PatientCreditEntry>(
  {
    type: { type: String, enum: ['add', 'deduct'], required: true },
    amount: { type: Number, required: true, min: 0 },
    balanceAfter: { type: Number, required: true, min: 0 },
    note: { type: String, trim: true, default: '' },
    date: { type: String, required: true },
    appointmentRef: { type: String, trim: true, default: '' },
    actorName: { type: String, trim: true, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const patientCreditSchema = new Schema<PatientCreditRecord>(
  {
    phoneKey: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    patientName: { type: String, trim: true, default: '' },
    balance: { type: Number, default: 0, min: 0 },
    history: { type: [creditEntrySchema], default: [] },
  },
  schemaOptions,
);

export const PatientCredit = mongoose.model<PatientCreditRecord>(
  'PatientCredit',
  patientCreditSchema,
);

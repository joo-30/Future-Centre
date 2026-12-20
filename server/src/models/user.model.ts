import type { UserRole } from '@future/shared';
import mongoose, { Schema } from 'mongoose';
import { schemaOptions } from './options.js';

export interface UserCreditEntry {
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

export interface UserRecord {
  _id: mongoose.Types.ObjectId;
  fileNumber?: number;
  name: string;
  phone: string;
  role: UserRole;
  age?: number | null;
  creditBalance?: number;
  creditHistory?: UserCreditEntry[];
  passwordHash: string;
  recoveryHash: string;
  authVersion: number;
  localDemoKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

const creditEntrySchema = new Schema<UserCreditEntry>(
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

const userSchema = new Schema<UserRecord>(
  {
    fileNumber: { type: Number, unique: true, sparse: true, index: true },
    name: { type: String, required: true },
    phone: { type: String, unique: true, required: true },
    role: {
      type: String,
      enum: ['patient', 'admin', 'doctor', 'receptionist'],
      default: 'patient',
      index: true,
    },
    age: { type: Number, default: null },
    creditBalance: { type: Number, default: 0, min: 0 },
    creditHistory: { type: [creditEntrySchema], default: [] },
    passwordHash: { type: String, required: true, select: false },
    recoveryHash: { type: String, required: true, select: false },
    authVersion: { type: Number, default: 0 },
    localDemoKey: { type: String, unique: true, sparse: true },
  },
  schemaOptions,
);

userSchema.index({ role: 1, createdAt: -1 });

export const User = mongoose.model<UserRecord>('User', userSchema);

import mongoose, { Schema } from 'mongoose';
import { schemaOptions } from './options.js';

export const expenseCategories = [
  'supplies',
  'hospitality',
  'maintenance',
  'transport',
  'rent_utilities',
  'zakat',
  'other',
] as const;

export type ExpenseCategoryType = (typeof expenseCategories)[number];

export const expenseFundingSources = ['daily_drawer', 'monthly_budget'] as const;

export type ExpenseFundingSourceType = (typeof expenseFundingSources)[number];

export interface ExpenseRecord {
  _id: mongoose.Types.ObjectId;
  date: string;
  title: string;
  category: ExpenseCategoryType;
  fundingSource: ExpenseFundingSourceType;
  billingMonth: string;
  amount: number;
  notes: string;
  createdByName: string;
  createdAt: Date;
  updatedAt: Date;
}

const expenseSchema = new Schema<ExpenseRecord>(
  {
    date: { type: String, required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    category: {
      type: String,
      enum: expenseCategories,
      default: 'other',
      index: true,
    },
    fundingSource: {
      type: String,
      enum: expenseFundingSources,
      default: 'daily_drawer',
      index: true,
    },
    billingMonth: { type: String, trim: true, default: '', index: true },
    amount: { type: Number, required: true, min: 0.01 },
    notes: { type: String, trim: true, maxlength: 300, default: '' },
    createdByName: { type: String, trim: true, default: '' },
  },
  schemaOptions,
);

expenseSchema.index({ date: -1, createdAt: -1 });

export const Expense = mongoose.model<ExpenseRecord>('Expense', expenseSchema);

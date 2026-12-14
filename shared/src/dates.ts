import { z } from 'zod';

export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'اختاري يومًا صحيحًا.');

export const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'اختاري شهرًا صحيحًا (YYYY-MM).');

export const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'اختاري وقتًا صحيحًا.');

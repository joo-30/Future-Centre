import { z } from 'zod';
import { phoneSchema } from './phone.js';

export const NEW_PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export const passwordSchema = z
  .string()
  .min(NEW_PASSWORD_MIN_LENGTH, 'استخدمي 8 خانات على الأقل.')
  .max(PASSWORD_MAX_LENGTH, 'الحد الأقصى 128 خانة.');

export const registerSchema = z
  .object({
    name: z.string().trim().min(3, 'اكتبي اسمك بالكامل.').max(100),
    phone: phoneSchema,
    password: passwordSchema,
    consent: z.boolean().refine(Boolean, 'الموافقة مطلوبة لإنشاء حساب.'),
  })
  .strict();

export const loginSchema = z
  .object({
    phone: phoneSchema,
    password: z.string().min(1, 'اكتبي كلمة المرور.').max(PASSWORD_MAX_LENGTH),
    remember: z.boolean().default(false),
  })
  .strict();

export const staffRoles = ['admin', 'doctor', 'receptionist'] as const;
export type StaffRole = (typeof staffRoles)[number];
export type UserRole = 'patient' | StaffRole;

export function isStaffRole(role?: string | null): role is StaffRole {
  return role === 'admin' || role === 'doctor' || role === 'receptionist';
}

/** Director / Dr. Rana private management roles with unrestricted dashboard access. */
export function isDirectorRole(role?: string | null): boolean {
  return role === 'admin' || role === 'doctor';
}

/** Clinic administration / reception staff role with scoped operational access. */
export function isClinicAdminRole(role?: string | null): boolean {
  return role === 'receptionist';
}

export interface UserPublic {
  id: string;
  fileNumber?: number;
  name: string;
  phone: string;
  role: UserRole;
  age?: number | null;
  createdAt: string;
}

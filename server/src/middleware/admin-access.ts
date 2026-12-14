import { isDirectorRole, isStaffRole } from '@future/shared';
import type { RequestHandler } from 'express';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { hash } from '../lib/crypto.js';

function hasValidAdminKey(supplied: string): boolean {
  const a = Buffer.from(hash(supplied));
  const b = Buffer.from(hash(config.ADMIN_API_KEY));
  return crypto.timingSafeEqual(a, b);
}

export const requireAdministrativeAccess: RequestHandler = (req, res, next) => {
  const supplied = req.get('X-Admin-Key') || '';
  const isStaff = isStaffRole(req.authUser?.role);
  if (!isStaff && !hasValidAdminKey(supplied))
    return res.status(401).json({
      error: {
        code: 'UNAUTHORIZED',
        message: 'هذا الإجراء يتطلب صلاحية الإدارة أو الطاقم الطبي.',
      },
    });
  res.set('Cache-Control', 'no-store');
  next();
};

/** Restricts endpoint strictly to Dr. Rana / Director roles (`admin` or `doctor`) or valid API key. */
export const requireDirectorAccess: RequestHandler = (req, res, next) => {
  const supplied = req.get('X-Admin-Key') || '';
  if (hasValidAdminKey(supplied) || isDirectorRole(req.authUser?.role)) {
    return next();
  }
  return res.status(403).json({
    error: {
      code: 'FORBIDDEN_DIRECTOR_ONLY',
      message: 'هذا الإجراء مخصص لحساب الدكتورة رنا فقط.',
    },
  });
};

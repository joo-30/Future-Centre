import type { RequestHandler } from 'express';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { hash } from '../lib/crypto.js';
export const requireAdministrativeAccess: RequestHandler = (req, res, next) => {
  const supplied = req.get('X-Admin-Key') || '';
  const a = Buffer.from(hash(supplied));
  const b = Buffer.from(hash(config.ADMIN_API_KEY));
  const isStaff = req.authUser?.role && ['admin', 'doctor', 'receptionist'].includes(req.authUser.role as any);
  if (!isStaff && !crypto.timingSafeEqual(a, b))
    return res
      .status(401)
      .json({ error: { code: 'UNAUTHORIZED', message: 'هذا الإجراء يتطلب صلاحية الإدارة أو الطاقم الطبي.' } });
  res.set('Cache-Control', 'no-store');
  next();
};

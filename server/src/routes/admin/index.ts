import { Router } from 'express';
import { router as analytics } from './analytics.routes.js';
import { router as appointments } from './appointments.routes.js';
import { router as capacity } from './capacity.routes.js';
import { router as catalog } from './catalog.routes.js';
import { router as deviceSessions } from './device-sessions.routes.js';
import { router as expenses } from './expenses.routes.js';
import { router as inbodyCollections } from './inbody-collections.routes.js';
import { router as monthlyReport } from './monthly-report.routes.js';
import { router as operations } from './operations.routes.js';
import { router as dailyReport } from './daily-report.routes.js';
import { router as patients } from './patients.routes.js';
import { router as schedule } from './schedule.routes.js';
import { router as settings } from './settings.routes.js';
import { router as stories } from './stories.routes.js';
export const adminRouter = Router();
adminRouter.use(
  analytics,
  appointments,
  capacity,
  schedule,
  patients,
  catalog,
  settings,
  stories,
  deviceSessions,
  expenses,
  inbodyCollections,
  operations,
  dailyReport,
  monthlyReport,
);

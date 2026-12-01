import mongoose from 'mongoose';
import { Appointment } from '../models/appointment.model.js';
import { ArticleModel } from '../models/article.model.js';
import { Audit } from '../models/audit.model.js';
import { Clinic } from '../models/clinic.model.js';
import { Expense } from '../models/expense.model.js';
import { InBody } from '../models/inbody.model.js';
import { Interest } from '../models/interest.model.js';
import { Reservation } from '../models/reservation.model.js';
import { ServiceModel } from '../models/service.model.js';
import { Session } from '../models/session.model.js';
import { StoryModel } from '../models/story.model.js';
import { SubscriptionModel } from '../models/subscription.model.js';
import { User } from '../models/user.model.js';

export async function connectDatabase(uri: string) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  // Migrate legacy unique Reservation index (without slotIndex) if present
  try {
    const indexes = await Reservation.collection.indexes();
    if (indexes.some((idx) => idx.name === 'provider_1_date_1_minute_1')) {
      await Reservation.collection.dropIndex('provider_1_date_1_minute_1');
    }
  } catch {
    // Collection may not exist yet on fresh DB
  }
  await Promise.all([
    Clinic.init(),
    ServiceModel.init(),
    ArticleModel.init(),
    Appointment.init(),
    Reservation.init(),
    Interest.init(),
    User.init(),
    Session.init(),
    SubscriptionModel.init(),
    StoryModel.init(),
    InBody.init(),
    Expense.init(),
    Audit.init(),
  ]);
}

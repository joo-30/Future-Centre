import mongoose from 'mongoose';
import { Audit } from '../models/audit.model.js';

export const audit = async (
  actorId: string | mongoose.Types.ObjectId | undefined,
  action: string,
  target: string,
) => {
  const normalizedActor =
    typeof actorId === 'string'
      ? mongoose.isValidObjectId(actorId)
        ? new mongoose.Types.ObjectId(actorId)
        : undefined
      : actorId;
  return Audit.create({ actorId: normalizedActor, action, target });
};

import mongoose from 'mongoose';
import { Appointment } from '../../models/appointment.model.js';
import { Reservation } from '../../models/reservation.model.js';
import { cells } from './policy.js';

export async function expirePending() {
  const pending = await Appointment.find({ status: 'pending', holdUntil: { $lte: new Date() } })
    .select('_id')
    .lean();
  for (const p of pending) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const updated = await Appointment.updateOne(
          { _id: p._id, status: 'pending', holdUntil: { $lte: new Date() } },
          {
            $set: { status: 'expired', holdUntil: null, reschedule: null },
            $push: {
              history: {
                status: 'expired',
                at: new Date(),
                message: 'انتهت مهلة مراجعة الطلب. يمكنك طلب وقت جديد.',
                actor: 'system',
              },
            },
          },
          { session },
        );
        if (updated.modifiedCount)
          await Reservation.deleteMany({ appointmentId: p._id }, { session });
      });
    } finally {
      await session.endSession();
    }
  }
}

export async function reserve(
  id: mongoose.Types.ObjectId,
  date: string,
  start: number,
  end: number,
  session: mongoose.ClientSession,
  slotCapacity = 1,
  allowOverlap = false,
) {
  const minuteCells = cells(start, end);
  const cap = Math.max(1, slotCapacity);
  let chosenSlot = 0;

  if (cap > 1 || allowOverlap) {
    const existing = await Reservation.find({
      provider: 'main',
      date,
      minute: { $in: minuteCells },
    })
      .select('slotIndex')
      .session(session)
      .lean();
    const usedSlots = new Set(existing.map((r) => r.slotIndex ?? 0));
    let found = -1;
    for (let idx = 0; idx < cap; idx++) {
      if (!usedSlots.has(idx)) {
        found = idx;
        break;
      }
    }
    if (found === -1) {
      if (!allowOverlap) {
        const err = new Error('Slot capacity full') as Error & { code?: number };
        err.code = 11000;
        throw err;
      }
      const maxUsed = usedSlots.size > 0 ? Math.max(...Array.from(usedSlots)) : cap - 1;
      found = maxUsed + 1;
    }
    chosenSlot = found;
  }

  await Reservation.insertMany(
    minuteCells.map((minute) => ({
      appointmentId: id,
      provider: 'main',
      date,
      minute,
      slotIndex: chosenSlot,
    })),
    { session, ordered: true },
  );
}

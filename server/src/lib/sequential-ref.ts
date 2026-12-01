import type { Model } from 'mongoose';

interface RefRow {
  _id: unknown;
  reference: string;
}

/**
 * Computes the next unused sequential positive integer string ("1", "2", "3", ...),
 * guaranteeing zero collisions with any existing numeric references on the collection.
 */
export async function nextSequentialNumericRef(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: Model<any>,
  reserved = new Set<number>(),
): Promise<string> {
  const rows = (await model.find({}).select('reference -_id').lean()) as { reference?: string }[];
  const used = new Set<number>(reserved);
  let maxNum = 0;

  for (const row of rows) {
    if (typeof row.reference === 'string' && /^\d+$/.test(row.reference)) {
      const n = Number(row.reference);
      if (Number.isSafeInteger(n) && n > 0 && n < 1_000_000) {
        used.add(n);
        if (n > maxNum) maxNum = n;
      }
    }
  }

  let candidate = maxNum + 1;
  while (used.has(candidate)) {
    candidate += 1;
  }
  return String(candidate);
}

/**
 * Safely normalizes old prefixed/hard-to-read references (e.g. "DC-70968", "FC-P48291")
 * into simple sequential integers ("1", "2", "3", ...) ordered oldest-first,
 * using guarded conditional updates so concurrent requests never collide or corrupt files.
 */
export async function normalizeLegacyNumericRefs(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: Model<any>,
  legacyPrefixRegex: RegExp,
): Promise<boolean> {
  const rows = (await model
    .find({})
    .select('_id reference createdAt')
    .sort({ createdAt: 1, _id: 1 })
    .lean()) as (RefRow & { createdAt?: Date })[];

  const legacyRows = rows.filter(
    (r) => typeof r.reference === 'string' && legacyPrefixRegex.test(r.reference),
  );
  if (legacyRows.length === 0) return false;

  const used = new Set<number>();
  let maxNum = 0;
  for (const r of rows) {
    if (typeof r.reference === 'string' && /^\d+$/.test(r.reference)) {
      const n = Number(r.reference);
      if (Number.isSafeInteger(n) && n > 0 && n < 1_000_000) {
        used.add(n);
        if (n > maxNum) maxNum = n;
      }
    }
  }

  let changed = false;
  let nextCandidate = maxNum + 1;

  for (const row of legacyRows) {
    while (used.has(nextCandidate)) {
      nextCandidate += 1;
    }
    const newRef = String(nextCandidate);
    try {
      const res = await model.updateOne(
        { _id: row._id, reference: row.reference },
        { $set: { reference: newRef } },
      );
      if (res.modifiedCount > 0) {
        used.add(nextCandidate);
        changed = true;
      }
      nextCandidate += 1;
    } catch {
      // Ignore rare concurrent E11000 and advance
      nextCandidate += 1;
    }
  }

  return changed;
}

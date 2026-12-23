import type { HydratedDocument, Model } from "mongoose";

interface StoredFields {
  receivedAt: Date;
}

export interface SavedRecord {
  id: string;
  receivedAt: Date;
}

async function trimToMaxHistory<T extends StoredFields>(
  model: Model<T>,
  maxHistory: number,
): Promise<void> {
  const staleDocuments = await model
    .find({}, { _id: 1 })
    .sort({ receivedAt: -1, _id: -1 })
    .skip(maxHistory)
    .exec();

  if (staleDocuments.length === 0) {
    return;
  }

  await model
    .deleteMany({ _id: { $in: staleDocuments.map((document) => document._id) } })
    .exec();
}

export async function saveWithRetention<T extends StoredFields>(
  model: Model<T>,
  fields: Omit<T, "receivedAt">,
  maxHistory: number,
): Promise<SavedRecord> {
  const receivedAt = new Date();
  const created: HydratedDocument<T> = await model.create({
    ...fields,
    receivedAt,
  } as T);

  await trimToMaxHistory(model, maxHistory);

  return {
    id: created._id.toString(),
    receivedAt,
  };
}

export async function findLatest<T extends StoredFields>(
  model: Model<T>,
): Promise<HydratedDocument<T> | null> {
  return model
    .findOne()
    .sort({ receivedAt: -1, _id: -1 })
    .exec();
}

import mongoose from "mongoose";

const SERVER_SELECTION_TIMEOUT_MS = 5000;

export async function connectDatabase(uri: string, dbName: string): Promise<void> {
  await mongoose.connect(uri, {
    dbName,
    serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
  });
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

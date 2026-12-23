import { Schema, model, type Model } from "mongoose";

export interface StreamChunkDocument {
  mimeType: "video/webm";
  data: Buffer;
  sizeBytes: number;
  receivedAt: Date;
}

const streamChunkSchema = new Schema<StreamChunkDocument>(
  {
    mimeType: {
      type: String,
      enum: ["video/webm"],
      required: true,
      default: "video/webm",
    },
    data: { type: Buffer, required: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    receivedAt: { type: Date, required: true, default: Date.now },
  },
  {
    collection: "stream_chunks",
    versionKey: false,
  },
);

streamChunkSchema.index({ receivedAt: -1, _id: -1 });

export const StreamChunkModel: Model<StreamChunkDocument> = model<StreamChunkDocument>(
  "StreamChunk",
  streamChunkSchema,
);

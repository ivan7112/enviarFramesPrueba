import { Schema, model, type Model } from "mongoose";

export interface VideoDocument {
  mimeType: "video/webm";
  data: Buffer;
  sizeBytes: number;
  receivedAt: Date;
}

const videoSchema = new Schema<VideoDocument>(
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
    collection: "videos",
    versionKey: false,
  },
);

videoSchema.index({ receivedAt: -1, _id: -1 });

export const VideoModel: Model<VideoDocument> = model<VideoDocument>("Video", videoSchema);

import { Schema, model, type Model } from "mongoose";

export type DetectionData = Record<string, unknown>;

export interface DetectionDocument {
  data: DetectionData;
  frameMimeType: "image/jpeg";
  frameData: Buffer;
  frameSizeBytes: number;
  receivedAt: Date;
}

const detectionSchema = new Schema<DetectionDocument>(
  {
    data: { type: Schema.Types.Mixed, required: true },
    frameMimeType: {
      type: String,
      enum: ["image/jpeg"],
      required: true,
      default: "image/jpeg",
    },
    frameData: { type: Buffer, required: true },
    frameSizeBytes: { type: Number, required: true, min: 1 },
    receivedAt: { type: Date, required: true, default: Date.now },
  },
  {
    collection: "detections",
    versionKey: false,
    minimize: false,
  },
);

detectionSchema.index({ receivedAt: -1, _id: -1 });

export const DetectionModel: Model<DetectionDocument> = model<DetectionDocument>(
  "Detection",
  detectionSchema,
);

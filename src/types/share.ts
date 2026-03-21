export type ShareFrom = "pc" | "phone" | "system";

export type TextShareItem = {
  id: string;
  kind: "text";
  from: ShareFrom;
  text: string;
  ts: number;
};

export type ImageShareItem = {
  id: string;
  kind: "image";
  from: "pc" | "phone";
  imageUrl: string;
  fileName: string;
  mimeType: string;
  ts: number;
};

export type ShareItem = TextShareItem | ImageShareItem;

export type ImageMetaPayload = {
  roomId: string;
  transferId: string;
  fileName: string;
  mimeType: string;
  totalChunks: number;
  from: "pc" | "phone";
};

export type ImageChunkPayload = {
  roomId: string;
  transferId: string;
  index: number;
  chunk: string;
};

export type ImageCompletePayload = {
  roomId: string;
  transferId: string;
};
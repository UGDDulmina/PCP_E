export type ShareFrom = "pc" | "phone" | "system";

export type TextShareItem = {
  id: string;
  kind: "text";
  from: ShareFrom;
  text: string;
  ts: number;
};

export type FileShareItem = {
  id: string;
  kind: "image" | "video" | "file";
  from: "pc" | "phone";
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileUrl: string;
  ts: number;
};

export type ShareItem = TextShareItem | FileShareItem;
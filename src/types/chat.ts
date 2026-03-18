export type ChatFrom = "pc" | "phone" | "system";

export type ChatMessage = {
  id: string;
  from: ChatFrom;
  text: string;
  ts: number;
};

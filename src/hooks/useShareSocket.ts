import { useCallback, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import type {
  ShareItem,
  ImageMetaPayload,
  ImageChunkPayload,
  ImageCompletePayload,
} from "../types/share";

type Status = "idle" | "connecting" | "connected" | "disconnected" | "error";

type IncomingImageBuffer = {
  meta: ImageMetaPayload;
  chunks: string[];
};

const CHUNK_SIZE = 32000;

const uid = (): string => `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const EVENTS = {
  JOIN: "join",
  SEND_TEXT: "send_text",
  TEXT_RECEIVED: "text_received",
  PEER_JOINED: "peer-joined",
  PEER_LEFT: "peer-left",
  SEND_IMAGE_META: "send_image_meta",
  SEND_IMAGE_CHUNK: "send_image_chunk",
  SEND_IMAGE_COMPLETE: "send_image_complete",
  IMAGE_META_RECEIVED: "image_meta_received",
  IMAGE_CHUNK_RECEIVED: "image_chunk_received",
  IMAGE_COMPLETE_RECEIVED: "image_complete_received",
} as const;

const splitBase64IntoChunks = (base64: string, chunkSize: number = CHUNK_SIZE): string[] => {
  const chunks: string[] = [];
  for (let i = 0; i < base64.length; i += chunkSize) {
    chunks.push(base64.slice(i, i + chunkSize));
  }
  return chunks;
};

const fileToDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

export const useShareSocket = () => {
  const socketRef = useRef<Socket | null>(null);
  const incomingImagesRef = useRef<Record<string, IncomingImageBuffer>>({});

  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string>("");
  const [items, setItems] = useState<ShareItem[]>([]);
  const [peers, setPeers] = useState<number>(0);

  const addSystem = useCallback((text: string) => {
    setItems((prev) => [...prev, { id: uid(), kind: "text", from: "system", text, ts: Date.now() }]);
  }, []);

  const connect = useCallback((serverUrl: string, roomId: string, deviceName: string) => {
    if (!serverUrl || !roomId) {
      setError("Server URL and Room ID are required.");
      setStatus("error");
      return;
    }

    setError("");
    setStatus("connecting");

    const socket = io(serverUrl, {
      transports: ["websocket"],
      reconnection: true,
      reconnectionAttempts: 10,
      timeout: 8000,
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      setStatus("connected");
      addSystem(`Connected. Joining room: ${roomId}`);
      socket.emit(EVENTS.JOIN, { roomId, deviceName });
    });

    socket.on("disconnect", () => {
      setStatus("disconnected");
      setPeers(0);
      addSystem("Disconnected.");
    });

    socket.on("connect_error", () => {
      setStatus("error");
      setError("Connection failed.");
      addSystem("Connection error.");
    });

    socket.on(EVENTS.PEER_JOINED, () => {
      setPeers((p) => p + 1);
      addSystem("Phone joined.");
    });

    socket.on(EVENTS.PEER_LEFT, () => {
      setPeers((p) => Math.max(0, p - 1));
      addSystem("Phone left.");
    });

    socket.on(EVENTS.TEXT_RECEIVED, (data: { text: string; from?: "pc" | "phone"; ts?: number }) => {
      setItems((prev) => [
        ...prev,
        {
          id: uid(),
          kind: "text",
          from: data.from ?? "phone",
          text: data.text,
          ts: data.ts ?? Date.now(),
        },
      ]);
    });

    socket.on(EVENTS.IMAGE_META_RECEIVED, (meta: ImageMetaPayload) => {
      incomingImagesRef.current[meta.transferId] = {
        meta,
        chunks: new Array(meta.totalChunks).fill(""),
      };
    });

    socket.on(EVENTS.IMAGE_CHUNK_RECEIVED, (payload: ImageChunkPayload) => {
      const transfer = incomingImagesRef.current[payload.transferId];
      if (!transfer) return;
      transfer.chunks[payload.index] = payload.chunk;
    });

    socket.on(EVENTS.IMAGE_COMPLETE_RECEIVED, (payload: ImageCompletePayload) => {
      const transfer = incomingImagesRef.current[payload.transferId];
      if (!transfer) return;

      const base64 = transfer.chunks.join("");
      const imageUrl = `data:${transfer.meta.mimeType};base64,${base64}`;

      setItems((prev) => [
        ...prev,
        {
          id: uid(),
          kind: "image",
          from: transfer.meta.from === "pc" ? "phone" : "pc",
          imageUrl,
          fileName: transfer.meta.fileName,
          mimeType: transfer.meta.mimeType,
          ts: Date.now(),
        },
      ]);

      delete incomingImagesRef.current[payload.transferId];
    });
  }, [addSystem]);

  const disconnect = useCallback(() => {
    socketRef.current?.disconnect();
    socketRef.current = null;
    setStatus("disconnected");
    setPeers(0);
  }, []);

  const sendText = useCallback((roomId: string, text: string) => {
    const socket = socketRef.current;
    if (!socket || socket.disconnected) {
      setError("Not connected.");
      return;
    }

    const clean = text.trim();
    if (!clean) return;

    setItems((prev) => [
      ...prev,
      { id: uid(), kind: "text", from: "pc", text: clean, ts: Date.now() },
    ]);

    socket.emit(EVENTS.SEND_TEXT, { roomId, text: clean, from: "pc" });
  }, []);

  const sendImage = useCallback(async (roomId: string, file: File) => {
    const socket = socketRef.current;
    if (!socket || socket.disconnected) {
      setError("Not connected.");
      return;
    }

    const dataUrl = await fileToDataUrl(file);
    const base64 = dataUrl.split(",")[1] ?? "";
    const chunks = splitBase64IntoChunks(base64);
    const transferId = uid();

    const meta: ImageMetaPayload = {
      roomId,
      transferId,
      fileName: file.name,
      mimeType: file.type || "image/jpeg",
      totalChunks: chunks.length,
      from: "pc",
    };

    setItems((prev) => [
      ...prev,
      {
        id: uid(),
        kind: "image",
        from: "pc",
        imageUrl: dataUrl,
        fileName: file.name,
        mimeType: file.type || "image/jpeg",
        ts: Date.now(),
      },
    ]);

    socket.emit(EVENTS.SEND_IMAGE_META, meta);

    chunks.forEach((chunk, index) => {
      const payload: ImageChunkPayload = {
        roomId,
        transferId,
        index,
        chunk,
      };
      socket.emit(EVENTS.SEND_IMAGE_CHUNK, payload);
    });

    socket.emit(EVENTS.SEND_IMAGE_COMPLETE, {
      roomId,
      transferId,
    } satisfies ImageCompletePayload);
  }, []);

  return {
    status,
    error,
    peers,
    items,
    connect,
    disconnect,
    sendText,
    sendImage,
  };
};
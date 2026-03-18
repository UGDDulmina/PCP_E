import { useCallback, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import type { ChatMessage } from "../types/chat";

type Status = "idle" | "connecting" | "connected" | "disconnected" | "error";

type JoinPayload = { roomId: string; deviceName: string };
type SendTextPayload = { roomId: string; text: string; from: "pc" | "phone" };

type TextReceivedPayload = { text: string; from?: "pc" | "phone"; ts?: number };

const EVENTS = {
  JOIN: "join",
  SEND_TEXT: "send_text",
  TEXT_RECEIVED: "text_received",
  PEER_JOINED: "peer-joined",
  PEER_LEFT: "peer-left",
} as const;

const uid = (): string => `${Date.now()}-${Math.random().toString(16).slice(2)}`;

export const useTextShareSocket = () => {
  const socketRef = useRef<Socket | null>(null);

  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [peers, setPeers] = useState<number>(0);

  const addSystemMessage = useCallback((text: string) => {
    setMessages((prev) => [...prev, { id: uid(), from: "system", text, ts: Date.now() }]);
  }, []);

  const disconnect = useCallback(() => {
    socketRef.current?.disconnect();
    socketRef.current = null;
    setPeers(0);
    setStatus("disconnected");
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
      addSystemMessage(`Connected. Joining room: ${roomId}`);

      const payload: JoinPayload = { roomId, deviceName };
      socket.emit(EVENTS.JOIN, payload);
    });

    socket.on("disconnect", () => {
      setStatus("disconnected");
      addSystemMessage("Disconnected.");
      setPeers(0);
    });

    socket.on("connect_error", () => {
      setStatus("error");
      setError("Connection failed. Check URL / firewall / internet.");
      addSystemMessage("Connection error.");
    });

    socket.on(EVENTS.PEER_JOINED, () => {
      setPeers((p) => p + 1);
      addSystemMessage("Phone joined.");
    });

    socket.on(EVENTS.PEER_LEFT, () => {
      setPeers((p) => Math.max(0, p - 1));
      addSystemMessage("Phone left.");
    });

    socket.on(EVENTS.TEXT_RECEIVED, (data: TextReceivedPayload) => {
      const from = data.from ?? "phone";
      setMessages((prev) => [
        ...prev,
        { id: uid(), from, text: data.text, ts: data.ts ?? Date.now() },
      ]);
    });
  }, [addSystemMessage]);

  const sendText = useCallback((roomId: string, text: string) => {
    const socket = socketRef.current;
    if (!socket || socket.disconnected) {
      setError("Not connected.");
      return;
    }

    const clean = text.trim();
    if (!clean) return;

    // add locally to chat immediately
    setMessages((prev) => [...prev, { id: uid(), from: "pc", text: clean, ts: Date.now() }]);

    const payload: SendTextPayload = { roomId, text: clean, from: "pc" };
    socket.emit(EVENTS.SEND_TEXT, payload);
  }, []);

  return {
    status,
    error,
    peers,
    messages,
    connect,
    disconnect,
    sendText,
    EVENTS, // if you want to inspect
  };
};

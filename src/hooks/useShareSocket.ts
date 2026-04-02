import { useCallback, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import type { ShareItem, FileShareItem } from "../types/share";

type Status = "idle" | "connecting" | "connected" | "disconnected" | "error";

const uid = (): string => `${Date.now()}-${Math.random().toString(16).slice(2)}`;

export const useShareSocket = () => {
  const socketRef = useRef<Socket | null>(null);
  const serverUrlRef = useRef<string>("");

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

    serverUrlRef.current = serverUrl;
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
      socket.emit("join", { roomId, deviceName });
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

    socket.on("peer-joined", () => {
      setPeers((p) => p + 1);
      addSystem("Phone joined.");
    });

    socket.on("peer-left", () => {
      setPeers((p) => Math.max(0, p - 1));
      addSystem("Phone left.");
    });

    socket.on("text_received", (data: { text: string; from?: "pc" | "phone"; ts?: number }) => {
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

    socket.on("file_received", (data: FileShareItem) => {
      setItems((prev) => [...prev, data]);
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

    socket.emit("send_text", { roomId, text: clean, from: "pc" });
  }, []);

  const sendFile = useCallback(async (roomId: string, file: File) => {
    const serverUrl = serverUrlRef.current;
    if (!serverUrl) {
      setError("Server URL unavailable.");
      return;
    }

    const formData = new FormData();
    formData.append("roomId", roomId);
    formData.append("from", "pc");
    formData.append("file", file);

    const response = await fetch(`${serverUrl}/upload`, {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
       const errorText = await response.text();
       console.log("UPLOAD FAILED:", response.status, errorText);
       setError(`File upload failed: ${response.status}`);
       return;
     }

    const uploaded = (await response.json()) as FileShareItem;
    setItems((prev) => [...prev, uploaded]);
  }, []);

  return {
    status,
    error,
    peers,
    items,
    connect,
    disconnect,
    sendText,
    sendFile,
  };
};
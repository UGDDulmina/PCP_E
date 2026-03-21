import express from "express";
import http from "http";
import cors from "cors";
import { Server } from "socket.io";
import os from "os";

const LOCAL_PORT = 5050;

let started = false;
let localUrl = "";
let httpServer: http.Server | null = null;

const getLocalIpAddress = (): string => {
  const nets = os.networkInterfaces();

  for (const name of Object.keys(nets)) {
    const netInfo = nets[name];
    if (!netInfo) continue;

    for (const net of netInfo) {
      if (net.family === "IPv4" && !net.internal) {
        return net.address;
      }
    }
  }

  return "127.0.0.1";
};

export const startLocalServer = async (): Promise<string> => {
  if (started && localUrl) return localUrl;

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "50mb" }));

  app.get("/", (_req, res) => {
    res.send("PC Pairing offline server is running");
  });

  app.get("/health", (_req, res) => {
    res.json({ ok: true, mode: "offline" });
  });

  const server = http.createServer(app);
  const io = new Server(server, {
    cors: { origin: "*" },
    maxHttpBufferSize: 50 * 1024 * 1024,
  });

  io.on("connection", (socket) => {
    socket.on("join", ({ roomId, deviceName }: { roomId: string; deviceName: string }) => {
      socket.join(roomId);
      socket.data.roomId = roomId;
      socket.data.deviceName = deviceName;

      socket.to(roomId).emit("peer-joined", {
        peerId: socket.id,
        deviceName,
      });
    });

    socket.on(
      "send_text",
      ({ roomId, text, from }: { roomId: string; text: string; from: "pc" | "phone" }) => {
        socket.to(roomId).emit("text_received", {
          text,
          from,
          ts: Date.now(),
        });
      }
    );
    socket.on("send_image_meta", (payload) => {
      socket.to(payload.roomId).emit("image_meta_received", payload);
    });

    socket.on("send_image_chunk", (payload) => {
      socket.to(payload.roomId).emit("image_chunk_received", payload);
    });

    socket.on("send_image_complete", (payload) => {
      socket.to(payload.roomId).emit("image_complete_received", payload);
    });

    socket.on("disconnect", () => {
      const roomId = socket.data.roomId as string | undefined;
      if (roomId) {
        socket.to(roomId).emit("peer-left", {
          peerId: socket.id,
        });
      }
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.listen(LOCAL_PORT, "0.0.0.0", () => resolve());
    server.on("error", reject);
  });

  httpServer = server;
  started = true;

  const ip = getLocalIpAddress();
  localUrl = `http://${ip}:${LOCAL_PORT}`;

  console.log(`[offline-server] running at ${localUrl}`);

  return localUrl;
};

export const getLocalServerUrl = (): string => localUrl;

export const stopLocalServer = async (): Promise<void> => {
  if (!httpServer) return;

  await new Promise<void>((resolve, reject) => {
    httpServer?.close((err) => {
      if (err) reject(err);
      else resolve();
    });
  });

  httpServer = null;
  started = false;
  localUrl = "";
};
import express, { Request, Response } from "express";
import http from "http";
import cors from "cors";
import path from "path";
import fs from "fs";
import os from "os";
import multer, { StorageEngine } from "multer";
import { Server } from "socket.io";
import { nanoid } from "nanoid";

type JoinPayload = {
  roomId: string;
  deviceName: string;
};

type SendTextPayload = {
  roomId: string;
  text: string;
  from: string;
};

type FileReceivedPayload = {
  id: string;
  kind: "image" | "video" | "file";
  from: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileUrl: string;
  ts: number;
};

type PeerJoinedPayload = {
  peerId: string;
  deviceName: string;
};

type PeerLeftPayload = {
  peerId: string;
};

type TextReceivedPayload = {
  text: string;
  from: string;
  ts: number;
};

interface ClientToServerEvents {
  join: (payload: JoinPayload) => void;
  send_text: (payload: SendTextPayload) => void;
}

interface ServerToClientEvents {
  "peer-joined": (payload: PeerJoinedPayload) => void;
  "peer-left": (payload: PeerLeftPayload) => void;
  text_received: (payload: TextReceivedPayload) => void;
  file_received: (payload: FileReceivedPayload) => void;
}

interface InterServerEvents {}

interface SocketData {
  roomId?: string;
  deviceName?: string;
}

let app: express.Express | null = null;
let server: http.Server | null = null;
let io: Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
> | null = null;

let currentPort: number | null = null;
let localServerUrl: string | null = null;

function getLocalIpAddress(): string {
  const interfaces = os.networkInterfaces();

  for (const name of Object.keys(interfaces)) {
    const networkInterface = interfaces[name];
    if (!networkInterface) continue;

    for (const net of networkInterface) {
      const familyV4Value = typeof net.family === "string" ? "IPv4" : 4;
      const isIPv4 = net.family === familyV4Value;

      if (isIPv4 && !net.internal) {
        return net.address;
      }
    }
  }

  return "127.0.0.1";
}

const getFileKind = (
  mimeType: string = "",
  originalName: string = ""
): "image" | "video" | "file" => {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";

  const lower = originalName.toLowerCase();
  if (/\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(lower)) return "image";
  if (/\.(mp4|mov|avi|mkv|webm|3gp|m4v)$/i.test(lower)) return "video";

  return "file";
};

export function getLocalServerUrl(): string | null {
  return localServerUrl;
}

export async function startLocalServer(port: number = 0): Promise<string> {
  if (server && localServerUrl) {
    return localServerUrl;
  }

  app = express();
  app.use(cors());
  app.use(express.json({ limit: "10mb" }));
  app.set("trust proxy", 1);

  const uploadDir = path.join(__dirname, "uploads");
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  // const storage: StorageEngine = multer.diskStorage({
  //   destination: (
  //     _req: Request,
  //     _file: Express.Multer.File,
  //     cb: (error: Error | null, destination: string) => void
  //   ) => {
  //     cb(null, uploadDir);
  //   },
  //   filename: (
  //     _req: Request,
  //     file: Express.Multer.File,
  //     cb: (error: Error | null, filename: string) => void
  //   ) => {
  //     const safeName = file.originalname.replace(/\s+/g, "_");
  //     cb(
  //       null,
  //       `${Date.now()}-${Math.random().toString(16).slice(2)}-${safeName}`
  //     );
  //   },
  // });
       const storage = multer.diskStorage({
       destination: (_req: any, _file: any, cb: any) => {
               cb(null, uploadDir);
                  },
       filename: (_req: any, file: any, cb: any) => {
               cb(null, Date.now() + "-" + file.originalname);
                  },
       });

  const upload = multer({
    storage,
    limits: {
      fileSize: 200 * 1024 * 1024,
    },
  });

  app.get("/", (_req: Request, res: Response) => {
    res.send("PC Pairing server is running");
  });

  app.get("/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get("/new-room", (_req: Request, res: Response) => {
    res.json({ roomId: nanoid(6).toUpperCase() });
  });

  app.use("/uploads", express.static(uploadDir));

  app.post("/upload", upload.single("file"), (req: Request, res: Response) => {
    try {
      const file = req.file;
      const { roomId, from } = req.body as { roomId?: string; from?: string };

      if (!file) {
        return res.status(400).json({ error: "No file uploaded" });
      }

      if (!roomId || !from) {
        return res.status(400).json({ error: "roomId and from are required" });
      }

      const baseUrl = localServerUrl ?? `${req.protocol}://${req.get("host")}`;
      const fileUrl = `${baseUrl}/uploads/${file.filename}`;
      const kind = getFileKind(file.mimetype, file.originalname);

      const payload: FileReceivedPayload = {
        id: nanoid(10),
        kind,
        from,
        fileName: file.originalname,
        mimeType: file.mimetype || "application/octet-stream",
        fileSize: file.size,
        fileUrl,
        ts: Date.now(),
      };

      io?.to(roomId).emit("file_received", payload);
      return res.json(payload);
    } catch (error) {
      console.error("Upload error:", error);
      return res.status(500).json({ error: "Upload failed" });
    }
  });

  server = http.createServer(app);

  io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >(server, {
    cors: { origin: "*" },
    maxHttpBufferSize: 50 * 1024 * 1024,
  });

  io.on("connection", (socket) => {
    socket.on("join", ({ roomId, deviceName }) => {
      socket.join(roomId);
      socket.data.roomId = roomId;
      socket.data.deviceName = deviceName;

      socket.to(roomId).emit("peer-joined", {
        peerId: socket.id,
        deviceName,
      });
    });

    socket.on("send_text", ({ roomId, text, from }) => {
      socket.to(roomId).emit("text_received", {
        text,
        from,
        ts: Date.now(),
      });
    });

    socket.on("disconnect", () => {
      const roomId = socket.data.roomId;
      if (roomId) {
        socket.to(roomId).emit("peer-left", {
          peerId: socket.id,
        });
      }
    });
  });

  await new Promise<void>((resolve, reject) => {
    if (!server) {
      reject(new Error("Server instance was not created"));
      return;
    }

    server.once("error", reject);
    server.listen(port, "0.0.0.0", () => {
      resolve();
    });
  });

  const addressInfo = server.address();

  if (!addressInfo || typeof addressInfo === "string") {
    throw new Error("Failed to resolve server address");
  }

  currentPort = addressInfo.port;
  const localIp = getLocalIpAddress();
  localServerUrl = `http://${localIp}:${currentPort}`;

  console.log(`Local server running on ${localServerUrl}`);
  return localServerUrl;
}

export async function stopLocalServer(): Promise<void> {
  if (io) {
    await io.close();
    io = null;
  }

  if (server) {
    await new Promise<void>((resolve, reject) => {
      server!.close((err?: Error) => {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      });
    });

    server = null;
  }

  app = null;
  currentPort = null;
  localServerUrl = null;
}
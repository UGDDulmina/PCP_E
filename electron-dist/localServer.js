"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getLocalServerUrl = getLocalServerUrl;
exports.startLocalServer = startLocalServer;
exports.stopLocalServer = stopLocalServer;
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const cors_1 = __importDefault(require("cors"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const os_1 = __importDefault(require("os"));
const multer_1 = __importDefault(require("multer"));
const socket_io_1 = require("socket.io");
const nanoid_1 = require("nanoid");
let app = null;
let server = null;
let io = null;
let localServerUrl = null;
function getLocalIpAddress() {
    const interfaces = os_1.default.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        const networkInterface = interfaces[name];
        if (!networkInterface)
            continue;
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
const getFileKind = (mimeType = "", originalName = "") => {
    if (mimeType.startsWith("image/"))
        return "image";
    if (mimeType.startsWith("video/"))
        return "video";
    const lower = originalName.toLowerCase();
    if (/\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(lower))
        return "image";
    if (/\.(mp4|mov|avi|mkv|webm|3gp|m4v)$/i.test(lower))
        return "video";
    return "file";
};
function getLocalServerUrl() {
    return localServerUrl;
}
async function startLocalServer(writableBaseDir, port = 0) {
    if (server && localServerUrl) {
        return localServerUrl;
    }
    app = (0, express_1.default)();
    app.use((0, cors_1.default)());
    app.use(express_1.default.json({ limit: "10mb" }));
    app.set("trust proxy", 1);
    const uploadDir = path_1.default.join(writableBaseDir, "uploads");
    fs_1.default.mkdirSync(uploadDir, { recursive: true });
    console.log("OFFLINE UPLOAD DIR:", uploadDir);
    const storage = multer_1.default.diskStorage({
        destination: (_req, _file, cb) => {
            cb(null, uploadDir);
        },
        filename: (_req, file, cb) => {
            const safeName = file.originalname.replace(/\s+/g, "_");
            cb(null, `${Date.now()}-${Math.random().toString(16).slice(2)}-${safeName}`);
        },
    });
    const upload = (0, multer_1.default)({
        storage,
        limits: {
            fileSize: 200 * 1024 * 1024,
        },
    });
    app.get("/", (_req, res) => {
        res.send("PC Pairing server is running");
    });
    app.get("/health", (_req, res) => {
        res.json({ ok: true });
    });
    app.get("/new-room", (_req, res) => {
        res.json({ roomId: (0, nanoid_1.nanoid)(6).toUpperCase() });
    });
    app.use("/uploads", express_1.default.static(uploadDir));
    app.post("/upload", upload.single("file"), (req, res) => {
        try {
            console.log("UPLOAD BODY:", req.body);
            console.log("UPLOAD FILE:", req.file);
            const file = req.file;
            const { roomId, from } = req.body;
            if (!file) {
                return res.status(400).json({ error: "No file uploaded" });
            }
            if (!roomId || !from) {
                return res.status(400).json({ error: "roomId and from are required" });
            }
            const baseUrl = localServerUrl ?? `${req.protocol}://${req.get("host")}`;
            const fileUrl = `${baseUrl}/uploads/${file.filename}`;
            const kind = getFileKind(file.mimetype, file.originalname);
            const payload = {
                id: (0, nanoid_1.nanoid)(10),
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
        }
        catch (error) {
            console.error("Upload error:", error);
            return res.status(500).json({
                error: "Upload failed",
                message: error?.message || String(error),
                stack: error?.stack || null,
            });
        }
    });
    server = http_1.default.createServer(app);
    io = new socket_io_1.Server(server, {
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
    await new Promise((resolve, reject) => {
        if (!server) {
            reject(new Error("Server instance was not created"));
            return;
        }
        server.once("error", reject);
        server.listen(port, "0.0.0.0", () => resolve());
    });
    const addressInfo = server.address();
    if (!addressInfo || typeof addressInfo === "string") {
        throw new Error("Failed to resolve server address");
    }
    const localIp = getLocalIpAddress();
    localServerUrl = `http://${localIp}:${addressInfo.port}`;
    console.log(`Local server running on ${localServerUrl}`);
    return localServerUrl;
}
async function stopLocalServer() {
    if (io) {
        await io.close();
        io = null;
    }
    if (server) {
        await new Promise((resolve, reject) => {
            server.close((err) => {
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
    localServerUrl = null;
}

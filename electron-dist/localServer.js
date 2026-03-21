"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.stopLocalServer = exports.getLocalServerUrl = exports.startLocalServer = void 0;
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const cors_1 = __importDefault(require("cors"));
const socket_io_1 = require("socket.io");
const os_1 = __importDefault(require("os"));
const LOCAL_PORT = 5050;
let started = false;
let localUrl = "";
let httpServer = null;
const getLocalIpAddress = () => {
    const nets = os_1.default.networkInterfaces();
    for (const name of Object.keys(nets)) {
        const netInfo = nets[name];
        if (!netInfo)
            continue;
        for (const net of netInfo) {
            if (net.family === "IPv4" && !net.internal) {
                return net.address;
            }
        }
    }
    return "127.0.0.1";
};
const startLocalServer = async () => {
    if (started && localUrl)
        return localUrl;
    const app = (0, express_1.default)();
    app.use((0, cors_1.default)());
    app.use(express_1.default.json({ limit: "50mb" }));
    app.get("/", (_req, res) => {
        res.send("PC Pairing offline server is running");
    });
    app.get("/health", (_req, res) => {
        res.json({ ok: true, mode: "offline" });
    });
    const server = http_1.default.createServer(app);
    const io = new socket_io_1.Server(server, {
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
            const roomId = socket.data.roomId;
            if (roomId) {
                socket.to(roomId).emit("peer-left", {
                    peerId: socket.id,
                });
            }
        });
    });
    await new Promise((resolve, reject) => {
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
exports.startLocalServer = startLocalServer;
const getLocalServerUrl = () => localUrl;
exports.getLocalServerUrl = getLocalServerUrl;
const stopLocalServer = async () => {
    if (!httpServer)
        return;
    await new Promise((resolve, reject) => {
        httpServer?.close((err) => {
            if (err)
                reject(err);
            else
                resolve();
        });
    });
    httpServer = null;
    started = false;
    localUrl = "";
};
exports.stopLocalServer = stopLocalServer;

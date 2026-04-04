"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const path_1 = __importDefault(require("path"));
const localServer_1 = require("./localServer");
let win = null;
const createWindow = async () => {
    const writableDir = electron_1.app.getPath("userData");
    await (0, localServer_1.startLocalServer)(writableDir);
    win = new electron_1.BrowserWindow({
        width: 1100,
        height: 700,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path_1.default.join(__dirname, "preload.js"),
        },
    });
    if (process.env.VITE_DEV_SERVER_URL) {
        await win.loadURL(process.env.VITE_DEV_SERVER_URL);
    }
    else {
        const indexPath = path_1.default.join(electron_1.app.getAppPath(), "dist", "index.html");
        await win.loadFile(indexPath);
    }
};
electron_1.app.whenReady().then(async () => {
    electron_1.ipcMain.handle("app:get-offline-server-url", async () => {
        const existing = (0, localServer_1.getLocalServerUrl)();
        if (existing)
            return existing;
        const writableDir = electron_1.app.getPath("userData");
        return (0, localServer_1.startLocalServer)(writableDir);
    });
    await createWindow();
});
electron_1.app.on("window-all-closed", async () => {
    await (0, localServer_1.stopLocalServer)();
    if (process.platform !== "darwin")
        electron_1.app.quit();
});

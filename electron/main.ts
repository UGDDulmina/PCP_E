import { app, BrowserWindow, ipcMain } from "electron";
import path from "path";
import { startLocalServer, getLocalServerUrl, stopLocalServer } from "./localServer";

let win: BrowserWindow | null = null;

const createWindow = async (): Promise<void> => {
  const writableDir = app.getPath("userData");
  await startLocalServer(writableDir);

  win = new BrowserWindow({
    width: 1100,
    height: 700,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, "preload.js"),
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    await win.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    const indexPath = path.join(app.getAppPath(), "dist", "index.html");
    await win.loadFile(indexPath);
  }
};

app.whenReady().then(async () => {
  ipcMain.handle("app:get-offline-server-url", async () => {
    const existing = getLocalServerUrl();
    if (existing) return existing;

    const writableDir = app.getPath("userData");
    return startLocalServer(writableDir);
  });

  await createWindow();
});

app.on("window-all-closed", async () => {
  await stopLocalServer();
  if (process.platform !== "darwin") app.quit();
});
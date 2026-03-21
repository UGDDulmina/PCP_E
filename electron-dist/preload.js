"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
electron_1.contextBridge.exposeInMainWorld("electronAPI", {
    getOfflineServerUrl: async () => {
        return electron_1.ipcRenderer.invoke("app:get-offline-server-url");
    },
});

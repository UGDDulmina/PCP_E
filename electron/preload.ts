import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("electronAPI", {
  getOfflineServerUrl: async (): Promise<string> => {
    return ipcRenderer.invoke("app:get-offline-server-url");
  },
});
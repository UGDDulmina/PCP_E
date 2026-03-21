export {};

declare global {
  interface Window {
    electronAPI: {
      getOfflineServerUrl: () => Promise<string>;
    };
  }
}
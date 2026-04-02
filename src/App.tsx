import React, { useEffect, useMemo, useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { generateRoomCode } from "./utils/room";
import { useTextShareSocket } from "./hooks/useTextShareSocket";
import { useShareSocket } from "./hooks/useShareSocket";


type Mode = "offline" | "online";

const DEFAULT_ONLINE_URL = "https://pcparing.onrender.com";

const formatTime = (ts: number): string =>
  new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/* ─── Global CSS ─────────────────────────────────────────────────────────── */
const GLOBAL_CSS = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  html {
    width: 100%; height: 100%; overflow: hidden;
  }
  body {
    width: 100%; height: 100%; overflow: hidden; margin: 0; padding: 0;
  }
  #root {
    width: 100%; height: 100%; overflow: hidden;
    display: flex; flex-direction: column;
  }

  .pcp-root {
    width: 100%;
    height: 100%;
    flex: 1;
    display: flex;
    flex-direction: column;
    background: #131615;
    color: #d4dcd4;
    font-family: 'DM Mono', 'Fira Code', 'Courier New', monospace;
    overflow: hidden;
  }

  /* ── Header ── */
  .pcp-header {
    flex-shrink: 0;
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 13px 22px;
    border-bottom: 1px solid #1c2420;
    background: #131615;
    gap: 12px;
    z-index: 10;
  }
  .pcp-header-left { display: flex; align-items: center; gap: 10px; }
  .pcp-app-name {
    font-size: 17px; font-weight: 700; letter-spacing: -0.02em; color: #e2ece2;
  }
  .pcp-app-tag {
    font-size: 9px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase;
    color: #4ade80; background: rgba(74,222,128,0.08); border: 1px solid rgba(74,222,128,0.2);
    border-radius: 4px; padding: 2px 7px;
  }
  .pcp-mode-bar {
    display: flex; background: #0c0f0d; border-radius: 8px;
    padding: 3px; border: 1px solid #1c2420;
  }
  .pcp-mode-btn {
    padding: 5px 16px; border-radius: 6px; border: none;
    background: transparent; color: #435043; cursor: pointer;
    font-size: 10px; font-weight: 700; letter-spacing: 0.08em;
    text-transform: uppercase; font-family: inherit; transition: all 0.15s;
    white-space: nowrap;
  }
  .pcp-mode-btn.active { background: #1e2a1e; color: #4ade80; }

  /* ── Body ── */
  .pcp-body {
    flex: 1;
    width: 100%;
    display: grid;
    grid-template-columns: 290px 1fr;
    overflow: hidden;
    min-height: 0;
    min-width: 0;
  }

  /* ── Left panel — fills full height, no dead space ── */
  .pcp-left {
    display: flex;
    flex-direction: column;
    border-right: 1px solid #1c2420;
    overflow: hidden;           /* no scroll — sections share height */
    min-height: 0;
  }

  /* Each section gets equal natural height; QR section grows to fill remaining */
  .pcp-section {
    padding: 16px 18px;
    border-bottom: 1px solid #1c2420;
    flex-shrink: 0;
  }
  .pcp-section-fill {
    padding: 16px 18px;
    flex: 1;                    /* fills leftover space */
    display: flex;
    flex-direction: column;
    min-height: 0;
    border-bottom: none;
  }

  .pcp-sec-label {
    font-size: 9px; font-weight: 700; letter-spacing: 0.15em;
    text-transform: uppercase; color: #364236; margin-bottom: 11px;
  }

  /* Room code */
  .pcp-room-row { display: flex; gap: 8px; align-items: center; }
  .pcp-room-box {
    flex: 1; background: #0c0f0d; border: 1px solid #1c2420;
    border-radius: 9px; padding: 10px 12px; font-size: 22px; font-weight: 700;
    letter-spacing: 0.2em; color: #4ade80; text-align: center;
  }
  .pcp-refresh-btn {
    width: 42px; height: 42px; border-radius: 9px; border: 1px solid #1c2420;
    background: #0c0f0d; color: #4a6a4a; cursor: pointer; font-size: 16px;
    display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    transition: color 0.15s, border-color 0.15s;
  }
  .pcp-refresh-btn:hover { color: #4ade80; border-color: rgba(74,222,128,0.35); }

  /* Server URL */
  .pcp-url-box {
    background: #0c0f0d; border: 1px solid #1c2420; border-radius: 8px;
    padding: 8px 12px; font-size: 10px; color: #4a6a4a;
    word-break: break-all; line-height: 1.5; letter-spacing: 0.02em;
    min-height: 34px; display: flex; align-items: center;
  }
  .pcp-url-box.ready { color: #6a9a6a; }

  /* Action buttons */
  .pcp-btn-row { display: flex; gap: 8px; }
  .pcp-connect-btn {
    flex: 1; padding: 10px 0; border-radius: 9px;
    font-size: 11px; font-weight: 700; letter-spacing: 0.06em;
    font-family: inherit; cursor: pointer; transition: all 0.18s;
    border: 1px solid #2a3a2a; background: #111814; color: #c8d8c8;
  }
  .pcp-connect-btn:hover:not(:disabled) { border-color: rgba(74,222,128,0.4); color: #4ade80; }
  .pcp-connect-btn.connected {
    border-color: rgba(74,222,128,0.3); background: rgba(74,222,128,0.07);
    color: #4ade80; cursor: default;
  }
  .pcp-connect-btn.connecting { color: #4a5a4a; cursor: default; }
  .pcp-connect-btn:disabled { opacity: 0.5; }
  .pcp-disconnect-btn {
    flex: 1; padding: 10px 0; border-radius: 9px;
    border: 1px solid #1c2420; background: transparent; color: #435043;
    cursor: pointer; font-size: 11px; font-weight: 700;
    letter-spacing: 0.06em; font-family: inherit; transition: all 0.15s;
  }
  .pcp-disconnect-btn:hover { color: #f87171; border-color: rgba(248,113,113,0.3); }

  /* Error */
  .pcp-error {
    margin-top: 10px; padding: 8px 11px; border-radius: 8px;
    background: rgba(239,68,68,0.06); border: 1px solid rgba(239,68,68,0.2);
    color: #f87171; font-size: 10px; line-height: 1.5;
  }

  /* QR — in fill section */
  .pcp-qr-inner {
    display: flex; flex-direction: column; align-items: center;
    justify-content: center; flex: 1; gap: 16px; min-height: 0;
  }
  .pcp-qr-frame {
    background: #fff; border-radius: 12px; padding: 10px;
    display: flex; align-items: center; justify-content: center;
    flex-shrink: 0;
  }
  .pcp-qr-placeholder {
    width: 110px; height: 110px; border: 1.5px dashed #ccc; border-radius: 8px;
    display: flex; align-items: center; justify-content: center;
    color: #aaa; font-size: 9px; text-align: center; line-height: 1.4;
  }
  .pcp-qr-caption {
    text-align: center; font-size: 10px; color: #4a6a4a; line-height: 1.6;
  }
  .pcp-qr-caption strong { display: block; color: #5a8a5a; font-weight: 700; margin-bottom: 3px; letter-spacing: 0.08em; text-transform: uppercase; font-size: 9px; }

  /* ── Right column ── */
  .pcp-right {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    min-height: 0;
    width: 100%;
    min-width: 0;
  }

  /* Status bar */
  .pcp-status-bar {
    flex-shrink: 0;
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    border-bottom: 1px solid #1c2420;
  }
  .pcp-status-cell {
    padding: 13px 18px;
    border-right: 1px solid #1c2420;
  }
  .pcp-status-cell:last-child { border-right: none; }
  .pcp-cell-label {
    font-size: 8px; font-weight: 700; letter-spacing: 0.15em;
    text-transform: uppercase; color: #2e3e2e; margin-bottom: 8px;
  }
  .pcp-cell-val { display: flex; align-items: center; gap: 8px; }
  .pcp-dot {
    width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0;
    background: #1e2e1e; transition: background 0.3s, box-shadow 0.3s;
  }
  .pcp-dot.connected { background: #4ade80; box-shadow: 0 0 0 3px rgba(74,222,128,0.18); }
  .pcp-dot.connecting { background: #facc15; box-shadow: 0 0 0 3px rgba(250,204,21,0.18); }
  .pcp-status-val {
    font-size: 11px; font-weight: 700; letter-spacing: 0.08em;
    text-transform: uppercase; color: #3a4a3a; transition: color 0.2s;
  }
  .pcp-status-val.connected { color: #4ade80; }
  .pcp-status-val.connecting { color: #facc15; }
  .pcp-peers-num { font-size: 22px; font-weight: 700; color: #4ade80; line-height: 1; }
  .pcp-peers-unit { font-size: 11px; color: #2e3e2e; }
  .pcp-mode-val { font-size: 12px; font-weight: 600; color: #6a8a6a; letter-spacing: 0.04em; }

  /* Messages area — fills all remaining height */
  .pcp-msg-area {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    min-height: 0;
  }
  .pcp-msg-header {
    flex-shrink: 0;
    display: flex; align-items: center; justify-content: space-between;
    padding: 11px 18px; border-bottom: 1px solid #1c2420;
  }
  .pcp-msg-count { font-size: 10px; color: #2a3a2a; }

  /* Message list scrolls, fills remaining */
  .pcp-msg-list {
    flex: 1; overflow-y: auto; min-height: 0;
    display: flex; flex-direction: column;
    gap: 10px; padding: 16px 18px;
  }
  .pcp-msg-list::-webkit-scrollbar { width: 4px; }
  .pcp-msg-list::-webkit-scrollbar-track { background: transparent; }
  .pcp-msg-list::-webkit-scrollbar-thumb { background: #1c2420; border-radius: 4px; }

  .pcp-empty {
    flex: 1; display: flex; align-items: center; justify-content: center;
    color: #253225; font-size: 12px; font-style: italic; letter-spacing: 0.04em;
  }
  .pcp-msg-wrap { display: flex; flex-direction: column; }
  .pcp-msg-wrap.pc { align-items: flex-end; }
  .pcp-msg-wrap.phone { align-items: flex-start; }
  .pcp-msg-meta {
    font-size: 9px; color: #2e3e2e; margin-bottom: 4px;
    letter-spacing: 0.08em; text-transform: uppercase;
  }
  .pcp-bubble {
    max-width: 66%; padding: 9px 14px;
    font-size: 13px; line-height: 1.6; word-break: break-word;
  }
  .pcp-bubble.pc {
    border-radius: 14px 14px 4px 14px;
    background: rgba(74,222,128,0.08); border: 1px solid rgba(74,222,128,0.15); color: #a8d8a8;
  }
  .pcp-bubble.phone {
    border-radius: 14px 14px 14px 4px;
    background: #1a2020; border: 1px solid #222e22; color: #a8bca8;
  }

  /* Input bar — sticks to bottom */
  .pcp-input-bar {
    flex-shrink: 0;
    display: flex; gap: 10px;
    padding: 13px 18px;
    border-top: 1px solid #1c2420;
    background: #131615;
  }
  .pcp-text-input {
    flex: 1; padding: 11px 14px; border-radius: 9px;
    border: 1px solid #1c2420; background: #0c0f0d;
    color: #c8d8c8; font-size: 13px; font-family: inherit; outline: none;
    transition: border-color 0.15s;
  }
  .pcp-text-input:focus { border-color: rgba(74,222,128,0.35); }
  .pcp-text-input::placeholder { color: #253225; }
  .pcp-send-btn {
    padding: 0 22px; border-radius: 9px;
    border: 1px solid rgba(74,222,128,0.3); background: rgba(74,222,128,0.09);
    color: #4ade80; cursor: pointer; font-size: 12px; font-weight: 700;
    font-family: inherit; letter-spacing: 0.05em; white-space: nowrap;
    transition: background 0.15s, border-color 0.15s;
  }
  .pcp-send-btn:hover { background: rgba(74,222,128,0.16); border-color: rgba(74,222,128,0.5); }

  /* ── Responsive ── */
  @media (max-width: 860px) {
    .pcp-body { grid-template-columns: 240px 1fr; }
    .pcp-room-box { font-size: 18px; }
  }

  @media (max-width: 620px) {
    html, body, #root { overflow: auto; }
    .pcp-root { height: auto; min-height: 100vh; overflow: auto; }
    .pcp-body { grid-template-columns: 1fr; grid-template-rows: auto 1fr; overflow: visible; }
    .pcp-left { border-right: none; border-bottom: 1px solid #1c2420; overflow: visible; height: auto; min-height: 0; flex-shrink: 0; }
    .pcp-section-fill { flex: none; }
    .pcp-qr-inner { flex-direction: row; align-items: flex-start; justify-content: flex-start; }
    .pcp-right { min-height: 55vh; }
    .pcp-bubble { max-width: 85%; }
    .pcp-msg-list { padding: 12px 14px; }
    .pcp-input-bar { padding: 11px 14px; }
  }

  @media (max-width: 400px) {
    .pcp-status-bar { grid-template-columns: 1fr 1fr; }
    .pcp-status-cell:last-child { display: none; }
    .pcp-room-box { font-size: 16px; letter-spacing: 0.14em; }
  }
`;

function useGlobalStyle(css: string) {
  useEffect(() => {
    const el = document.createElement("style");
    el.textContent = css;
    document.head.appendChild(el);
    return () => { document.head.removeChild(el); };
  }, [css]);
}

const dotClass = (s: string) =>
  `pcp-dot${s === "connected" ? " connected" : s === "connecting" ? " connecting" : ""}`;
const statusValClass = (s: string) =>
  `pcp-status-val${s === "connected" ? " connected" : s === "connecting" ? " connecting" : ""}`;
const connectBtnClass = (s: string) =>
  `pcp-connect-btn${s === "connected" ? " connected" : s === "connecting" ? " connecting" : ""}`;

/* ─── Component ──────────────────────────────────────────────────────────── */
const App: React.FC = () => {
  const [mode, setMode] = useState<Mode>("offline");
  const [serverUrl, setServerUrl] = useState<string>("");
  const [isResolvingServerUrl, setIsResolvingServerUrl] = useState<boolean>(true);
  const [roomId, setRoomId] = useState<string>(() => generateRoomCode(6));
  const [deviceName] = useState<string>("My PC");
  const [text, setText] = useState<string>("");
  const msgListRef = useRef<HTMLDivElement>(null);

  const { status, error, peers, items, connect, disconnect, sendText, sendFile } = useShareSocket();

  useGlobalStyle(GLOBAL_CSS);

  useEffect(() => {
    const resolveServerUrl = async (): Promise<void> => {
      setIsResolvingServerUrl(true);
      try {
        if (mode === "offline") {
          const offlineUrl = await window.electronAPI.getOfflineServerUrl();
          setServerUrl(offlineUrl);
        } else {
          setServerUrl(DEFAULT_ONLINE_URL);
        }
      } catch (err) {
        console.error("Failed to resolve server URL", err);
        setServerUrl("");
      } finally {
        setIsResolvingServerUrl(false);
      }
    };
    void resolveServerUrl();
  }, [mode]);

  // Auto-scroll messages to bottom
  useEffect(() => {
    if (msgListRef.current) {
      msgListRef.current.scrollTop = msgListRef.current.scrollHeight;
    }
  }, [items]);

  const qrPayload = useMemo(
    () => JSON.stringify({ url: serverUrl, roomId, device: "pc" }),
    [serverUrl, roomId]
  );

  // Compute QR size based on available space — reasonable default
  const qrSize = 130;

  const handleSend = () => {
    if (!text.trim()) return;
    sendText(roomId, text);
    setText("");
  };

  return (
    <div className="pcp-root">

      {/* ── Header ── */}
      <header className="pcp-header">
        <div className="pcp-header-left">
          <span className="pcp-app-name">PCParing</span>
          <span className="pcp-app-tag">Text Bridge</span>
        </div>
        <div className="pcp-mode-bar">
          <button
            className={`pcp-mode-btn${mode === "offline" ? " active" : ""}`}
            onClick={() => setMode("offline")}
          >
            ◉ LAN
          </button>
          <button
            className={`pcp-mode-btn${mode === "online" ? " active" : ""}`}
            onClick={() => setMode("online")}
          >
            ◎ Internet
          </button>
        </div>
      </header>

      {/* ── Body ── */}
      <div className="pcp-body">

        {/* ════ LEFT PANEL ════ */}
        <aside className="pcp-left">

          {/* Room code */}
          <div className="pcp-section">
            <div className="pcp-sec-label">Room Code</div>
            <div className="pcp-room-row">
              <div className="pcp-room-box">{roomId}</div>
              <button
                className="pcp-refresh-btn"
                title="New room code"
                onClick={() => setRoomId(generateRoomCode(6))}
              >
                ↻
              </button>
            </div>
          </div>

          {/* Server URL */}
          <div className="pcp-section">
            <div className="pcp-sec-label">Server URL</div>
            <div className={`pcp-url-box${serverUrl ? " ready" : ""}`}>
              {isResolvingServerUrl
                ? "Resolving…"
                : serverUrl || "Unavailable"}
            </div>
          </div>

          {/* Actions */}
          <div className="pcp-section">
            <div className="pcp-sec-label">Actions</div>
            <div className="pcp-btn-row">
              <button
                className={connectBtnClass(status)}
                onClick={() => connect(serverUrl, roomId, deviceName)}
                disabled={
                  status === "connecting" ||
                  status === "connected" ||
                  isResolvingServerUrl ||
                  !serverUrl
                }
              >
                {status === "connected"
                  ? "✓ Connected"
                  : status === "connecting"
                  ? "Connecting…"
                  : isResolvingServerUrl
                  ? "Resolving…"
                  : "Connect"}
              </button>
              <button className="pcp-disconnect-btn" onClick={disconnect}>
                Disconnect
              </button>
            </div>
            {error && <div className="pcp-error">⚠ {error}</div>}
          </div>

          {/* QR — fill section, takes all remaining left-panel height */}
          <div className="pcp-section-fill">
            <div className="pcp-sec-label">Pair with Android</div>
            <div className="pcp-qr-inner">
              <div className="pcp-qr-frame">
                {serverUrl ? (
                  <QRCodeCanvas value={qrPayload} size={qrSize} />
                ) : (
                  <div className="pcp-qr-placeholder">
                    {isResolvingServerUrl ? "Resolving…" : "Unavailable"}
                  </div>
                )}
              </div>
              <p className="pcp-qr-caption">
                <strong>Scan to pair</strong>
                Open the Android app and scan. Server address and room code are encoded automatically.
              </p>
            </div>
          </div>

        </aside>

        {/* ════ RIGHT COLUMN ════ */}
        <div className="pcp-right">

          {/* Status bar */}
          <div className="pcp-status-bar">
            <div className="pcp-status-cell">
              <div className="pcp-cell-label">Status</div>
              <div className="pcp-cell-val">
                <span className={dotClass(status)} />
                <span className={statusValClass(status)}>{status}</span>
              </div>
            </div>
            <div className="pcp-status-cell">
              <div className="pcp-cell-label">Peers</div>
              <div className="pcp-cell-val">
                <span className="pcp-peers-num">{peers}</span>
                <span className="pcp-peers-unit">device{peers !== 1 ? "s" : ""}</span>
              </div>
            </div>
            <div className="pcp-status-cell">
              <div className="pcp-cell-label">Mode</div>
              <div className="pcp-cell-val">
                <span className="pcp-mode-val">{mode === "offline" ? "LAN" : "Internet"}</span>
              </div>
            </div>
          </div>

{/* Messages area — fills all remaining right-column height */}
<div className="pcp-msg-area">
  <div className="pcp-msg-header">
    <div className="pcp-sec-label" style={{ marginBottom: 0 }}>Messages</div>
    <span className="pcp-msg-count">
      {items.length > 0
        ? `${items.length} item${items.length !== 1 ? "s" : ""}`
        : "no messages"}
    </span>
  </div>

  <div className="pcp-msg-list" ref={msgListRef}>
    {items.length === 0 ? (
      <div className="pcp-empty">No messages yet — connect and start typing.</div>
    ) : (
      items.map((item) => (
        <div key={item.id} className={`pcp-msg-wrap ${item.from}`}>
          <div className="pcp-msg-meta">
            {item.from} · {formatTime(item.ts)}
          </div>

          {item.kind === "text" ? (
            <div className={`pcp-bubble ${item.from}`}>
              {item.text}
            </div>
          ) : item.kind === "image" ? (
            <div className={`pcp-bubble ${item.from}`} style={{ padding: 10 }}>
              <div style={{ marginBottom: 8, fontSize: 12, opacity: 0.8 }}>
                {item.fileName}
              </div>

              <img
                src={item.fileUrl}
                alt={item.fileName}
                style={{
                  maxWidth: "100%",
                  maxHeight: 260,
                  borderRadius: 10,
                  display: "block",
                  objectFit: "cover",
                }}
              />

              <div style={{ marginTop: 8 }}>
                <a
                  href={item.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  download={item.fileName}
                  style={{ fontSize: 12 }}
                >
                  Open / Download image
                </a>
              </div>
            </div>
          ) : item.kind === "video" ? (
            <div className={`pcp-bubble ${item.from}`} style={{ padding: 10 }}>
              <div style={{ marginBottom: 8, fontSize: 12, opacity: 0.8 }}>
                {item.fileName}
              </div>

              <video
                src={item.fileUrl}
                controls
                style={{
                  width: "100%",
                  maxHeight: 320,
                  borderRadius: 10,
                  display: "block",
                  background: "#000",
                }}
              />

              <div style={{ marginTop: 8 }}>
                <a
                  href={item.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  download={item.fileName}
                  style={{ fontSize: 12 }}
                >
                  Open / Download video
                </a>
              </div>
            </div>
          ) : (
            <div className={`pcp-bubble ${item.from}`} style={{ padding: 10 }}>
              <div style={{ fontWeight: 600, marginBottom: 6 }}>
                {item.fileName}
              </div>

              <div style={{ fontSize: 12, opacity: 0.75 }}>
                {item.mimeType || "Unknown file type"}
              </div>

              <div style={{ fontSize: 12, opacity: 0.75, marginTop: 4 }}>
                {typeof item.fileSize === "number"
                  ? `${(item.fileSize / 1024 / 1024).toFixed(2)} MB`
                  : ""}
              </div>

              <div style={{ marginTop: 8 }}>
                <a
                  href={item.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  download={item.fileName}
                  style={{ fontSize: 12 }}
                >
                  Download file
                </a>
              </div>
            </div>
          )}
        </div>
      ))
    )}
  </div>

  <div className="pcp-input-bar">
    <input
      className="pcp-text-input"
      value={text}
      onChange={(e) => setText(e.target.value)}
      placeholder="Type a message…"
      onKeyDown={(e) => {
        if (e.key === "Enter") handleSend();
      }}
    />

    <input
      id="filePicker"
      type="file"
      accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip,.rar"
      style={{ display: "none" }}
      onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) {
          void sendFile(roomId, file);
        }
        e.currentTarget.value = "";
      }}
    />

    <button
      className="pcp-send-btn"
      onClick={() => {
        const input = document.getElementById("filePicker") as HTMLInputElement | null;
        input?.click();
      }}
    >
      File
    </button>

    <button className="pcp-send-btn" onClick={handleSend}>
      Send ↑
    </button>
  </div>
</div>
        </div>
      </div>
    </div>
  );
};

export default App;
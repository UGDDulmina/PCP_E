import React, { useMemo, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";

import { generateRoomCode } from "./utils/room";
import { useTextShareSocket } from "./hooks/useTextShareSocket";

type Mode = "offline" | "online";

const DEFAULT_OFFLINE_URL = "http://192.168.1.10:4000"; // change to your LAN server
const DEFAULT_ONLINE_URL = "https://your-online-server.com"; // change to deployed server

const formatTime = (ts: number): string => {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

const App: React.FC = () => {
  const [mode, setMode] = useState<Mode>("offline");
  const [serverUrl, setServerUrl] = useState<string>(DEFAULT_OFFLINE_URL);
  const [roomId, setRoomId] = useState<string>(() => generateRoomCode(6));
  const [deviceName] = useState<string>("My PC");
  const [text, setText] = useState<string>("");

  const { status, error, peers, messages, connect, disconnect, sendText } = useTextShareSocket();

  const qrPayload = useMemo(() => {
    return JSON.stringify({
      url: serverUrl,
      roomId,
      device: "pc",
    });
  }, [serverUrl, roomId]);

  const onChangeMode = (m: Mode) => {
    setMode(m);
    setServerUrl(m === "offline" ? DEFAULT_OFFLINE_URL : DEFAULT_ONLINE_URL);
  };

  return (
    <div style={{ padding: 16, fontFamily: "sans-serif", maxWidth: 900, margin: "0 auto" }}>
      <h2>Stage 1 - Text Share (PC)</h2>

      <div style={{ display: "flex", gap: 12, marginBottom: 12 }}>
        <button
          onClick={() => onChangeMode("offline")}
          style={{
            padding: "8px 12px",
            borderRadius: 10,
            border: "1px solid #444",
            background: mode === "offline" ? "#ddd" : "#fff",
            cursor: "pointer",
          }}
        >
          Offline (LAN)
        </button>
        <button
          onClick={() => onChangeMode("online")}
          style={{
            padding: "8px 12px",
            borderRadius: 10,
            border: "1px solid #444",
            background: mode === "online" ? "#ddd" : "#fff",
            cursor: "pointer",
          }}
        >
          Online (Internet)
        </button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <div style={{ border: "1px solid #ccc", borderRadius: 12, padding: 12 }}>
          <h3>Connect</h3>

          <label style={{ display: "block", marginBottom: 6 }}>Server URL</label>
          <input
            value={serverUrl}
            onChange={(e) => setServerUrl(e.target.value)}
            placeholder="http://192.168.x.x:4000 or https://..."
            style={{ width: "100%", padding: 10, borderRadius: 10, border: "1px solid #bbb" }}
          />

          <div style={{ display: "flex", gap: 10, marginTop: 12, alignItems: "end" }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", marginBottom: 6 }}>Room Code</label>
              <input
                value={roomId}
                onChange={(e) => setRoomId(e.target.value.toUpperCase())}
                style={{ width: "100%", padding: 10, borderRadius: 10, border: "1px solid #bbb" }}
              />
            </div>
            <button
              onClick={() => setRoomId(generateRoomCode(6))}
              style={{
                padding: "10px 12px",
                borderRadius: 10,
                border: "1px solid #444",
                background: "#fff",
                cursor: "pointer",
              }}
            >
              New
            </button>
          </div>

          <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
            <button
              onClick={() => connect(serverUrl, roomId, deviceName)}
              disabled={status === "connecting" || status === "connected"}
              style={{
                padding: "10px 14px",
                borderRadius: 10,
                border: "1px solid #444",
                background: status === "connected" ? "#e8ffe8" : "#fff",
                cursor: "pointer",
              }}
            >
              {status === "connected" ? "Connected" : status === "connecting" ? "Connecting..." : "Connect"}
            </button>

            <button
              onClick={disconnect}
              style={{
                padding: "10px 14px",
                borderRadius: 10,
                border: "1px solid #444",
                background: "#fff",
                cursor: "pointer",
              }}
            >
              Disconnect
            </button>
          </div>

          <div style={{ marginTop: 10, fontSize: 14 }}>
            <div><b>Status:</b> {status}</div>
            <div><b>Peers:</b> {peers}</div>
            {error ? <div style={{ color: "crimson" }}><b>Error:</b> {error}</div> : null}
          </div>

          <hr style={{ margin: "16px 0" }} />

          <h3>Pair QR (Scan from Android)</h3>
          <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
            <div style={{ background: "#fff", padding: 10, borderRadius: 12, border: "1px solid #ddd" }}>
              <QRCodeCanvas value={qrPayload} size={160} />

            </div>
            <div style={{ fontSize: 13 }}>
              <div><b>QR contains:</b></div>
              <pre style={{ whiteSpace: "pre-wrap", background: "#f6f6f6", padding: 10, borderRadius: 10 }}>
{qrPayload}
              </pre>
              <div style={{ opacity: 0.8 }}>
                Android app should parse `url` + `roomId` and connect.
              </div>
            </div>
          </div>
        </div>

        <div style={{ border: "1px solid #ccc", borderRadius: 12, padding: 12 }}>
          <h3>Text Share</h3>

          <div
            style={{
              height: 360,
              overflow: "auto",
              border: "1px solid #ddd",
              borderRadius: 12,
              padding: 10,
              background: "#fafafa",
            }}
          >
            {messages.length === 0 ? (
              <div style={{ opacity: 0.7 }}>No messages yet.</div>
            ) : (
              messages.map((m) => (
                <div key={m.id} style={{ marginBottom: 10 }}>
                  <div style={{ fontSize: 12, opacity: 0.7 }}>
                    {m.from.toUpperCase()} • {formatTime(m.ts)}
                  </div>
                  <div
                    style={{
                      padding: 10,
                      borderRadius: 12,
                      border: "1px solid #ddd",
                      background: m.from === "pc" ? "#ffffff" : m.from === "phone" ? "#eef6ff" : "#f3f3f3",
                    }}
                  >
                    {m.text}
                  </div>
                </div>
              ))
            )}
          </div>

          <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Type a message..."
              style={{ flex: 1, padding: 10, borderRadius: 10, border: "1px solid #bbb" }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  sendText(roomId, text);
                  setText("");
                }
              }}
            />
            <button
              onClick={() => {
                sendText(roomId, text);
                setText("");
              }}
              style={{
                padding: "10px 14px",
                borderRadius: 10,
                border: "1px solid #444",
                background: "#fff",
                cursor: "pointer",
              }}
            >
              Send
            </button>
          </div>

          <div style={{ marginTop: 10, fontSize: 12, opacity: 0.75 }}>
            Tip: For offline mode, ensure Windows Firewall allows your server port.
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;

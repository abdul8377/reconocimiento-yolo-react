// El backend vive en el mismo host, puerto 8000.
// En producción (nginx), el proxy reenvía /api y /ws al backend,
// así que usamos rutas relativas. En desarrollo (vite), apuntamos al puerto 8000.
const isDev = import.meta.env.DEV;
const HOST = window.location.hostname;
export const BASE = isDev ? `http://${HOST}:8000` : "";
const wsProto = window.location.protocol === "https:" ? "wss:" : "ws:";
export const WS_URL = isDev
  ? `ws://${HOST}:8000/ws/detections`
  : `${wsProto}//${window.location.host}/ws/detections`;

async function j(path, opts) {
  const res = await fetch(BASE + path, opts);
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}

export const getStatus = () => j("/api/status");
export const getEvents = (limit = 60) => j(`/api/events?limit=${limit}`);
export const deleteEvent = (id) => fetch(`${BASE}/api/events/${id}`, { method: "DELETE" });
export const getStats = () => j("/api/stats");

export const getSettings = () => j("/api/settings");
export const saveSettings = (body) =>
  j("/api/settings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export const waConnect = () => j("/api/whatsapp/connect", { method: "POST" });
export const waStatus = () => j("/api/whatsapp/status");
export const waDisconnect = () => j("/api/whatsapp/disconnect", { method: "POST" });

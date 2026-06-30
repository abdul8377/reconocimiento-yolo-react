import { useEffect, useRef, useState } from "react";
import { waConnect, waStatus, waDisconnect, getSettings, saveSettings } from "../api";
import { MessageCircle, QrCode, Loader2, CheckCircle2, Power, Save, BellRing } from "lucide-react";

const BADGE = {
  open: { t: "Conectado", c: "text-live", d: "bg-live" },
  connecting: { t: "Esperando escaneo", c: "text-signal", d: "bg-signal" },
  close: { t: "Desconectado", c: "text-muted", d: "bg-muted" },
};

export default function WhatsAppPanel() {
  const [state, setState] = useState("close");
  const [qr, setQr] = useState(null);
  const [busy, setBusy] = useState(false);
  const pollRef = useRef(null);

  const [number, setNumber] = useState("");
  const [alerts, setAlerts] = useState(true);
  const [saved, setSaved] = useState(false);

  // Carga estado y configuración inicial.
  useEffect(() => {
    (async () => {
      try {
        const st = await waStatus(); setState(st.state);
        const cfg = await getSettings();
        setNumber(cfg.whatsapp_number || "");
        setAlerts(cfg.alerts_enabled);
      } catch { /* backend aún arrancando */ }
    })();
    return () => clearInterval(pollRef.current);
  }, []);

  function startPolling() {
    clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      try {
        const st = await waStatus();
        setState(st.state);
        if (st.state === "open") { setQr(null); clearInterval(pollRef.current); }
      } catch { /* ignore */ }
    }, 2500);
  }

  async function handleConnect() {
    setBusy(true);
    try {
      const res = await waConnect();
      setState(res.state);
      setQr(res.qr || null);
      if (res.state !== "open") startPolling();
    } catch {
      alert("No se pudo iniciar la vinculación. Revisa que el servicio de WhatsApp esté arriba.");
    } finally { setBusy(false); }
  }

  async function handleDisconnect() {
    setBusy(true);
    try { await waDisconnect(); setState("close"); setQr(null); }
    finally { setBusy(false); }
  }

  async function persist() {
    setSaved(false);
    await saveSettings({ whatsapp_number: number, alerts_enabled: alerts });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  const badge = BADGE[state] || BADGE.close;
  const connected = state === "open";

  return (
    <div className="max-w-3xl">
      <div className="mb-4">
        <h1 className="font-display text-xl font-semibold">WhatsApp</h1>
        <p className="text-sm text-muted">Vincula tu número y recibe una alerta con foto en cada detección.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Conexión */}
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageCircle className="h-4 w-4 text-live" />
              <h2 className="font-display text-sm font-semibold">Conexión</h2>
            </div>
            <div className="flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${badge.d} ${connected ? "pulse" : ""}`} />
              <span className={`font-mono text-[11px] ${badge.c}`}>{badge.t}</span>
            </div>
          </div>

          {/* Zona del QR / estado */}
          <div className="mb-4 grid min-h-[230px] place-items-center rounded-lg border border-line bg-inset p-4">
            {connected ? (
              <div className="flex flex-col items-center gap-2 text-center">
                <CheckCircle2 className="h-10 w-10 text-live" />
                <p className="font-display text-sm">Número vinculado</p>
                <p className="text-xs text-muted">Las alertas se enviarán a este WhatsApp.</p>
              </div>
            ) : qr ? (
              <div className="flex flex-col items-center gap-3">
                <img src={qr} alt="Código QR de WhatsApp"
                     className="h-48 w-48 rounded bg-white p-1.5" />
                <p className="text-center text-xs text-muted">
                  WhatsApp → Dispositivos vinculados → Vincular dispositivo
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 text-center text-muted">
                <QrCode className="h-9 w-9" />
                <p className="text-xs">Presiona “Vincular” para generar el código QR.</p>
              </div>
            )}
          </div>

          {connected ? (
            <button onClick={handleDisconnect} disabled={busy}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-line py-2.5 text-sm text-danger transition hover:bg-danger/10 disabled:opacity-50">
              <Power className="h-4 w-4" /> Desvincular
            </button>
          ) : (
            <button onClick={handleConnect} disabled={busy}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-live py-2.5 text-sm font-semibold text-void transition hover:opacity-90 disabled:opacity-50">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
              {busy ? "Generando…" : "Vincular dispositivo"}
            </button>
          )}
        </div>

        {/* Configuración de alertas */}
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-4 flex items-center gap-2">
            <BellRing className="h-4 w-4 text-signal" />
            <h2 className="font-display text-sm font-semibold">Alertas</h2>
          </div>

          <label className="mb-1.5 block text-sm text-muted">Número de destino</label>
          <input
            value={number}
            onChange={(e) => setNumber(e.target.value.replace(/[^\d]/g, ""))}
            placeholder="51999888777"
            inputMode="numeric"
            className="mb-1 w-full rounded-lg border border-line bg-inset px-3 py-2.5 font-mono text-sm focus:border-live focus:outline-none"
          />
          <p className="mb-4 text-[11px] text-muted">Código de país + número, solo dígitos. Ej. Perú: 51 + 9 dígitos.</p>

          <button
            onClick={() => setAlerts((a) => !a)}
            className="mb-5 flex w-full items-center justify-between rounded-lg border border-line bg-inset px-3 py-2.5">
            <span className="text-sm">Enviar alertas a WhatsApp</span>
            <span className={`relative h-5 w-9 rounded-full transition ${alerts ? "bg-live" : "bg-line"}`}>
              <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${alerts ? "left-[18px]" : "left-0.5"}`} />
            </span>
          </button>

          <button onClick={persist}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-line py-2.5 text-sm transition hover:bg-white/5">
            {saved ? <CheckCircle2 className="h-4 w-4 text-live" /> : <Save className="h-4 w-4" />}
            {saved ? "Guardado" : "Guardar configuración"}
          </button>

          {!connected && (
            <p className="mt-4 text-[11px] text-signal/80">
              Vincula el dispositivo primero para que las alertas se entreguen.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

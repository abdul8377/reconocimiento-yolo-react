import { useEffect, useState } from "react";
import { getStatus } from "../api";
import { Cpu, Activity, Users, MessageCircle, Camera } from "lucide-react";

function Stat({ icon: Icon, label, value, tone = "text-muted" }) {
  return (
    <div className="flex items-center gap-2">
      <Icon className={`h-3.5 w-3.5 ${tone}`} />
      <span className="hidden font-mono text-[11px] uppercase tracking-wider text-muted sm:inline">
        {label}
      </span>
      <span className={`font-mono text-[13px] font-medium ${tone}`}>{value}</span>
    </div>
  );
}

const WA_LABEL = { open: "Conectado", connecting: "Vinculando", close: "Desconectado" };

export default function StatusBar() {
  const [s, setS] = useState(null);
  const [clock, setClock] = useState("");

  useEffect(() => {
    let alive = true;
    async function poll() {
      try {
        const data = await getStatus();
        if (alive) setS(data);
      } catch {
        if (alive) setS(null);
      }
    }
    poll();
    const i = setInterval(poll, 2000);
    const c = setInterval(() => setClock(new Date().toLocaleTimeString()), 1000);
    return () => { alive = false; clearInterval(i); clearInterval(c); };
  }, []);

  const camOk = s?.camera_ok;
  const wa = s?.whatsapp_state || "close";

  return (
    <div className="flex items-center justify-between gap-4 border-b border-line bg-surface/70 px-4 py-2.5 backdrop-blur">
      <div className="flex items-center gap-5 overflow-x-auto thin-scroll">
        <Stat
          icon={Camera}
          label="Cámara"
          value={camOk ? "Activa" : "Sin señal"}
          tone={camOk ? "text-live" : "text-danger"}
        />
        <Stat icon={Activity} label="FPS" value={s ? s.fps : "--"} />
        <Stat icon={Users} label="En cuadro" value={s ? s.active_tracks : "--"}
              tone={s?.active_tracks ? "text-signal" : "text-muted"} />
        <Stat icon={Cpu} label="Cómputo" value={s ? (s.device === "cpu" ? "CPU" : "GPU") : "--"} />
        <Stat
          icon={MessageCircle}
          label="WhatsApp"
          value={WA_LABEL[wa] || "Desconocido"}
          tone={wa === "open" ? "text-live" : wa === "connecting" ? "text-signal" : "text-muted"}
        />
      </div>
      <div className="flex items-center gap-2 whitespace-nowrap">
        <span className={`h-1.5 w-1.5 rounded-full ${camOk ? "bg-live pulse" : "bg-danger"}`} />
        <span className="font-mono text-[13px] tabular-nums text-muted">{clock}</span>
      </div>
    </div>
  );
}

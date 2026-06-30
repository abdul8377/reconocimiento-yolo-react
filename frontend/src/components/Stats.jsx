import { useEffect, useState } from "react";
import { getStats } from "../api";
import { BarChart, Bar, XAxis, ResponsiveContainer, Tooltip, CartesianGrid } from "recharts";
import { Camera, Clock, Send } from "lucide-react";

function Metric({ icon: Icon, label, value, tone }) {
  return (
    <div className="rise rounded-xl border border-line bg-surface p-5">
      <div className="mb-3 flex items-center gap-2">
        <Icon className={`h-4 w-4 ${tone}`} />
        <p className="font-mono text-[11px] uppercase tracking-wider text-muted">{label}</p>
      </div>
      <p className={`font-display text-4xl font-bold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

export default function Stats() {
  const [s, setS] = useState(null);

  useEffect(() => {
    async function load() { try { setS(await getStats()); } catch { /* */ } }
    load();
    const i = setInterval(load, 5000);
    return () => clearInterval(i);
  }, []);

  if (!s) return <p className="font-mono text-sm text-muted">Cargando métricas…</p>;

  return (
    <div>
      <div className="mb-4">
        <h1 className="font-display text-xl font-semibold">Estadísticas</h1>
        <p className="text-sm text-muted">Resumen de la actividad detectada.</p>
      </div>

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Metric icon={Camera} label="Capturas totales" value={s.total_events} tone="text-live" />
        <Metric icon={Clock} label="Últimas 24 h" value={s.last_24h} tone="text-white" />
        <Metric icon={Send} label="Alertas enviadas" value={s.alerts_sent} tone="text-signal" />
      </div>

      <div className="rounded-xl border border-line bg-surface p-5">
        <h2 className="mb-5 font-display text-sm font-semibold">Capturas por hora · últimas 12 h</h2>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={s.by_hour} barCategoryGap="30%">
            <CartesianGrid vertical={false} stroke="#1E2A38" />
            <XAxis dataKey="hour" tickLine={false} axisLine={{ stroke: "#1E2A38" }}
                   tick={{ fill: "#6B7B8C", fontSize: 11, fontFamily: "JetBrains Mono" }} />
            <Tooltip cursor={{ fill: "#1E2A3855" }}
                     contentStyle={{ background: "#0F141C", border: "1px solid #1E2A38",
                       borderRadius: 8, fontFamily: "JetBrains Mono", fontSize: 12, color: "#E6EDF3" }} />
            <Bar dataKey="count" fill="#2DD4BF" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
        {s.by_hour.length === 0 && (
          <p className="py-6 text-center font-mono text-xs text-muted">Sin datos en las últimas horas.</p>
        )}
      </div>
    </div>
  );
}

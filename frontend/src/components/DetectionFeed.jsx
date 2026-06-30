import { useEffect, useRef, useState } from "react";
import { WS_URL } from "../api";
import { Radio } from "lucide-react";

export default function DetectionFeed() {
  const [tracks, setTracks] = useState([]);
  const [online, setOnline] = useState(false);
  const wsRef = useRef(null);

  useEffect(() => {
    let retry;
    function open() {
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;
      ws.onopen = () => { setOnline(true); ws.send("hi"); };
      ws.onclose = () => { setOnline(false); retry = setTimeout(open, 2000); };
      ws.onmessage = (e) => {
        const data = JSON.parse(e.data);
        setTracks((data.tracks || []).sort((a, b) => a.track_id - b.track_id));
      };
    }
    open();
    return () => { clearTimeout(retry); wsRef.current?.close(); };
  }, []);

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-live" />
          <h2 className="font-display text-sm font-semibold">En cuadro</h2>
        </div>
        <span className={`font-mono text-[11px] ${online ? "text-live" : "text-muted"}`}>
          {online ? `${tracks.length} activo${tracks.length === 1 ? "" : "s"}` : "offline"}
        </span>
      </div>

      <div className="thin-scroll flex-1 space-y-1.5 overflow-y-auto p-2.5">
        {tracks.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-2 py-10 text-center">
            <p className="font-mono text-xs text-muted">Sin personas detectadas</p>
            <p className="text-[11px] text-muted/70">Las detecciones aparecen aquí en vivo</p>
          </div>
        )}
        {tracks.map((t) => (
          <div key={t.track_id}
               className="rise flex items-center justify-between rounded-lg border border-line/70 bg-inset px-3 py-2.5">
            <div className="flex items-center gap-3">
              <span className="grid h-7 w-7 place-items-center rounded bg-signal/15 font-mono text-[11px] font-bold text-signal">
                {t.track_id}
              </span>
              <span className="font-mono text-sm">Persona</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-1 w-12 overflow-hidden rounded-full bg-line">
                <div className="h-full bg-live" style={{ width: `${t.conf * 100}%` }} />
              </div>
              <span className="w-9 text-right font-mono text-[11px] text-muted">
                {(t.conf * 100).toFixed(0)}%
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

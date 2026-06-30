import { useEffect, useState } from "react";
import { getEvents, deleteEvent, BASE } from "../api";
import { Trash2, ImageOff, RefreshCw } from "lucide-react";

export default function Captures() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sel, setSel] = useState(null);

  async function load() {
    setLoading(true);
    try { setEvents(await getEvents(120)); } finally { setLoading(false); }
  }
  useEffect(() => {
    load();
    const i = setInterval(load, 8000);
    return () => clearInterval(i);
  }, []);

  async function remove(id) {
    await deleteEvent(id);
    setEvents((e) => e.filter((x) => x.id !== id));
    if (sel?.id === id) setSel(null);
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="font-display text-xl font-semibold">Capturas</h1>
          <p className="text-sm text-muted">Cada persona detectada queda registrada con su foto.</p>
        </div>
        <button onClick={load}
                className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-muted transition hover:text-white">
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Actualizar
        </button>
      </div>

      {!loading && events.length === 0 && (
        <div className="grid place-items-center rounded-xl border border-dashed border-line py-20 text-center">
          <ImageOff className="mb-3 h-8 w-8 text-muted" />
          <p className="font-display text-sm">Aún no hay capturas</p>
          <p className="text-sm text-muted">Aparecerán cuando el sistema detecte personas.</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {events.map((e) => (
          <div key={e.id}
               className="rise group relative overflow-hidden rounded-xl border border-line bg-surface">
            <button onClick={() => e.image && setSel(e)} className="block w-full">
              {e.image ? (
                <img src={BASE + e.image} alt={`Persona ${e.track_id}`}
                     className="aspect-[3/4] w-full object-cover transition group-hover:opacity-90" />
              ) : (
                <div className="grid aspect-[3/4] place-items-center bg-inset text-muted">
                  <ImageOff className="h-6 w-6" />
                </div>
              )}
            </button>
            <div className="flex items-center justify-between px-2.5 py-2">
              <div className="leading-tight">
                <p className="font-mono text-xs text-signal">#{e.track_id}</p>
                <p className="font-mono text-[10px] text-muted">
                  {new Date(e.created_at).toLocaleTimeString()}
                </p>
              </div>
              <button onClick={() => remove(e.id)}
                      className="text-muted opacity-0 transition hover:text-danger group-hover:opacity-100">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            {e.alerted && (
              <span className="absolute left-2 top-2 rounded bg-signal/90 px-1.5 py-0.5 font-mono text-[9px] font-bold text-void">
                ALERTA
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Vista ampliada */}
      {sel && (
        <div onClick={() => setSel(null)}
             className="fixed inset-0 z-50 flex items-center justify-center bg-void/85 p-6 backdrop-blur">
          <div className="max-w-md overflow-hidden rounded-xl border border-line bg-surface"
               onClick={(ev) => ev.stopPropagation()}>
            <img src={BASE + sel.image} alt="" className="max-h-[70vh] w-full object-contain bg-black" />
            <div className="flex items-center justify-between px-4 py-3 font-mono text-sm">
              <span className="text-signal">Persona #{sel.track_id}</span>
              <span className="text-muted">{new Date(sel.created_at).toLocaleString()}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

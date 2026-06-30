import { useState } from "react";
import StatusBar from "./components/StatusBar";
import LiveVideo from "./components/LiveVideo";
import DetectionFeed from "./components/DetectionFeed";
import Captures from "./components/Captures";
import WhatsAppPanel from "./components/WhatsAppPanel";
import Stats from "./components/Stats";
import { Eye, MonitorPlay, Images, MessageCircle, BarChart3 } from "lucide-react";

const NAV = [
  { id: "monitor", label: "Monitor", icon: MonitorPlay },
  { id: "capturas", label: "Capturas", icon: Images },
  { id: "whatsapp", label: "WhatsApp", icon: MessageCircle },
  { id: "stats", label: "Estadísticas", icon: BarChart3 },
];

export default function App() {
  const [tab, setTab] = useState("monitor");

  return (
    <div className="flex h-screen overflow-hidden text-white">
      {/* Sidebar */}
      <aside className="flex w-16 flex-col items-center border-r border-line bg-surface py-4 md:w-52 md:items-stretch md:px-3">
        <div className="mb-6 flex items-center gap-2.5 md:px-2">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-live/15">
            <Eye className="h-5 w-5 text-live" />
          </div>
          <div className="hidden md:block">
            <p className="font-display text-base font-bold leading-none tracking-tight">VIGÍA</p>
            <p className="font-mono text-[10px] text-muted">vigilancia · v1.0</p>
          </div>
        </div>

        <nav className="flex flex-1 flex-col gap-1">
          {NAV.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button key={id} onClick={() => setTab(id)} title={label}
                      className={`flex items-center justify-center gap-3 rounded-lg px-3 py-2.5 text-sm transition md:justify-start
                        ${active ? "bg-live/10 text-live" : "text-muted hover:bg-white/5 hover:text-white"}`}>
                <Icon className="h-5 w-5 shrink-0" />
                <span className="hidden md:inline">{label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Contenido */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <StatusBar />
        <main className="grid-surface flex-1 overflow-y-auto thin-scroll p-4 md:p-6">
          {tab === "monitor" && (
            <div className="grid h-full gap-4 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <LiveVideo />
              </div>
              <div className="min-h-[360px] lg:h-full">
                <DetectionFeed />
              </div>
            </div>
          )}
          {tab === "capturas" && <Captures />}
          {tab === "whatsapp" && <WhatsAppPanel />}
          {tab === "stats" && <Stats />}
        </main>
      </div>
    </div>
  );
}

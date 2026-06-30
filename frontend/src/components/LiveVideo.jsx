import { useEffect, useRef, useState } from "react";
import { BASE } from "../api";
import { Loader2, VideoOff } from "lucide-react";

export default function LiveVideo() {
  const imgRef = useRef(null);
  const [state, setState] = useState("connecting"); // connecting | live | down

  useEffect(() => {
    const img = imgRef.current;
    if (!img) return;

    // MJPEG: simplemente apuntamos el <img> al endpoint de streaming.
    // El navegador se encarga de actualizar los frames automáticamente.
    const src = `${BASE}/api/video_feed`;
    img.src = src;

    const onLoad = () => setState("live");
    const onError = () => {
      setState("down");
      // Reintentar tras 3 segundos
      setTimeout(() => {
        if (img) {
          setState("connecting");
          img.src = "";
          img.src = src;
        }
      }, 3000);
    };

    img.addEventListener("load", onLoad);
    img.addEventListener("error", onError);

    return () => {
      img.removeEventListener("load", onLoad);
      img.removeEventListener("error", onError);
      img.src = "";
    };
  }, []);

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-line bg-black">
      <img
        ref={imgRef}
        alt="Video en vivo"
        className="h-full w-full object-contain"
      />

      {/* Marcas de encuadre */}
      <span className="viewport-bracket vb-tl" />
      <span className="viewport-bracket vb-tr" />
      <span className="viewport-bracket vb-bl" />
      <span className="viewport-bracket vb-br" />
      {state === "live" && <div className="scanline" />}

      {/* Etiqueta REC */}
      <div className="absolute right-3 top-3 flex items-center gap-1.5 rounded bg-black/60 px-2 py-1 backdrop-blur">
        <span className={`h-2 w-2 rounded-full ${state === "live" ? "bg-danger pulse" : "bg-muted"}`} />
        <span className="font-mono text-[11px] font-semibold tracking-widest text-muted">
          {state === "live" ? "REC" : "OFF"}
        </span>
      </div>

      {/* Estados vacíos */}
      {state !== "live" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-muted">
          {state === "connecting" ? (
            <>
              <Loader2 className="h-7 w-7 animate-spin text-live" />
              <p className="font-mono text-xs">Estableciendo enlace de video…</p>
            </>
          ) : (
            <>
              <VideoOff className="h-7 w-7" />
              <p className="font-mono text-xs">Sin video. Reintentando enlace…</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

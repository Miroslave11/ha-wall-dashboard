import { useRef } from "react";
import type { RoomConfig } from "../config/types";
import { glowPath } from "../utils/projector";
import { Icon, type IconName } from "./Icon";

/** Bod, který jde v náhledu přesouvat (ikona, svítidlo, konce obrazovky televize). */
export interface PickerHandle {
  id: string;
  label: string;
  x: number;
  y: number;
  icon?: IconName;
}

interface Props {
  /** Všechny místnosti (náhled ukazuje celý půdorys, nebo jen vybranou místnost při `zoom`). */
  rooms: RoomConfig[];
  width: number;
  height: number;
  /** Místnost, ve které se bod nastavuje: bod se do ní omezí a ostatní jsou ztlumené. */
  roomId: string;
  handles: PickerHandle[];
  active: string;
  onActive: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
  /** Obrazovka televize (úsečka mezi dvěma body) se zářící půlelipsou; ikona je třetí bod. */
  screen?: { start: string; end: string; icon: string };
  /** LED pásek: úsečka od bodu `handle` o délce `length`. */
  strip?: { handle: string; length: number; vertical: boolean };
  /** Svítí? (záře televize v náhledu) */
  on?: boolean;
  /** Přiblíží náhled na vybranou místnost a ukáže mřížku po 20. */
  zoom?: boolean;
}

/** Okraj kolem místnosti při přiblížení. */
const ZOOM_PAD = 16;
/** Krok mřížky v souřadnicích půdorysu. */
const GRID = 20;

/**
 * Náhled půdorysu pro nastavení polohy: klepnutím nebo tažením se přesune vybraný bod
 * (souřadnice se spočítají samy). Bod se drží uvnitř vybrané místnosti.
 */
export function PlanPicker({ rooms, width, height, roomId, handles, active, onActive, onMove, screen, strip, on, zoom }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<string | null>(null);
  const host = rooms.find((r) => r.id === roomId);
  const vb = zoom && host
    ? { x: host.x - ZOOM_PAD, y: host.y - ZOOM_PAD, w: host.w + ZOOM_PAD * 2, h: host.h + ZOOM_PAD * 2 }
    : { x: 0, y: 0, w: width, h: height };
  /** Poměr proti celému půdorysu: velikost bodů a písma na obrazovce zůstává stejná i při přiblížení. */
  const k = vb.w / width;

  const toPlan = (e: { clientX: number; clientY: number }) => {
    const box = svgRef.current!.getBoundingClientRect();
    return { x: vb.x + ((e.clientX - box.left) / box.width) * vb.w, y: vb.y + ((e.clientY - box.top) / box.height) * vb.h };
  };
  const place = (id: string, e: { clientX: number; clientY: number }) => {
    const p = toPlan(e);
    const m = 6;
    const x = host ? Math.min(Math.max(p.x, host.x + m), host.x + host.w - m) : p.x;
    const y = host ? Math.min(Math.max(p.y, host.y + m), host.y + host.h - m) : p.y;
    onMove(id, Math.round(x), Math.round(y));
  };

  /** Ke kterému bodu se klepnutí vztahuje: blízký bod se vybere, jinak se přesune vybraný. */
  const nearest = (e: { clientX: number; clientY: number }) => {
    const p = toPlan(e);
    let best = active;
    let bestD = Infinity;
    for (const h of handles) {
      const d = Math.hypot(h.x - p.x, h.y - p.y);
      if (d < bestD) {
        best = h.id;
        bestD = d;
      }
    }
    return bestD <= 22 * k ? best : active;
  };

  const byId = (id: string) => handles.find((h) => h.id === id);
  const sc = screen ? { s: byId(screen.start), e: byId(screen.end), i: byId(screen.icon) } : undefined;
  const glow =
    sc?.s && sc.e && sc.i
      ? glowPath({ entity: "", x: sc.i.x, y: sc.i.y, screen: { x1: sc.s.x, y1: sc.s.y, x2: sc.e.x, y2: sc.e.y } }, 70, 120)
      : undefined;
  const stripH = strip ? byId(strip.handle) : undefined;
  const gridLines: number[] = [];
  if (zoom && host) for (let v = Math.ceil(host.x / GRID) * GRID; v <= host.x + host.w; v += GRID) gridLines.push(v);
  const gridRows: number[] = [];
  if (zoom && host) for (let v = Math.ceil(host.y / GRID) * GRID; v <= host.y + host.h; v += GRID) gridRows.push(v);

  return (
    <svg
      ref={svgRef}
      className="plan-picker"
      viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
      role="application"
      aria-label="Náhled půdorysu: klepnutím nebo tažením nastavíte polohu"
      onPointerDown={(e) => {
        const id = nearest(e);
        dragging.current = id;
        onActive(id);
        e.currentTarget.setPointerCapture(e.pointerId);
        place(id, e);
      }}
      onPointerMove={(e) => {
        if (dragging.current) place(dragging.current, e);
      }}
      onPointerUp={() => (dragging.current = null)}
      onPointerCancel={() => (dragging.current = null)}
    >
      {rooms.map((r) => (
        <g key={r.id} className={r.id === roomId ? "plan-picker-room plan-picker-room--active" : "plan-picker-room"}>
          <rect x={r.x + 1} y={r.y + 1} width={r.w - 2} height={r.h - 2} rx={6} style={{ strokeWidth: 1.5 * k }} />
          <text x={r.x + 8} y={r.y + 18 * k} style={{ fontSize: 13 * k }}>
            {r.name}
          </text>
          {(r.fixtures ?? []).map((f) => (
            <circle key={f.entity + f.x + f.y} className="plan-picker-fixture" cx={f.x} cy={f.y} r={3.5 * k} />
          ))}
        </g>
      ))}
      {gridLines.map((v) => (
        <line key={`gx${v}`} className="plan-picker-grid" x1={v} y1={host!.y} x2={v} y2={host!.y + host!.h} style={{ strokeWidth: k }} />
      ))}
      {gridRows.map((v) => (
        <line key={`gy${v}`} className="plan-picker-grid" x1={host!.x} y1={v} x2={host!.x + host!.w} y2={v} style={{ strokeWidth: k }} />
      ))}
      {glow && <path className={`plan-picker-glow${on ? " plan-picker-glow--on" : ""}`} d={glow} />}
      {sc?.s && sc.e && <line className="plan-picker-screen" x1={sc.s.x} y1={sc.s.y} x2={sc.e.x} y2={sc.e.y} style={{ strokeWidth: 3.5 * k }} />}
      {strip && stripH && (
        <line
          className="plan-picker-strip"
          x1={stripH.x}
          y1={stripH.y}
          x2={stripH.x + (strip.vertical ? 0 : strip.length)}
          y2={stripH.y + (strip.vertical ? strip.length : 0)}
          style={{ strokeWidth: 4 * k }}
        />
      )}
      {handles.map((h) => (
        <g key={h.id} className={`plan-picker-handle${h.id === active ? " plan-picker-handle--active" : ""}`} transform={`translate(${h.x} ${h.y})`}>
          <circle r={(h.icon ? 15 : 8) * k} style={{ strokeWidth: (h.id === active ? 3 : 2) * k }} />
          {h.icon && (
            <g transform={`translate(${-9 * k} ${-9 * k}) scale(${k})`} color="#fff">
              <Icon name={h.icon} size={18} strokeWidth={1.8} />
            </g>
          )}
        </g>
      ))}
    </svg>
  );
}

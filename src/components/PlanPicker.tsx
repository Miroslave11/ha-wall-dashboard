import { useRef } from "react";
import type { RoomConfig } from "../config/types";
import { glowPath } from "../utils/projector";
import { Icon, type IconName } from "./Icon";

/** Bod, který jde v náhledu přesouvat (ikona, konce obrazovky televize). */
export interface PickerHandle {
  id: string;
  label: string;
  x: number;
  y: number;
  icon?: IconName;
}

interface Props {
  /** Všechny místnosti (náhled ukazuje celý půdorys). */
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
  /** Svítí? (záře televize / stromku v náhledu) */
  on?: boolean;
}

/** Klíč pro zaokrouhlení souřadnic na celá čísla. */
const round = (n: number) => Math.round(n);

/**
 * Náhled půdorysu pro nastavení polohy: klepnutím nebo tažením se přesune vybraný bod
 * (souřadnice se spočítají samy). Bod se drží uvnitř vybrané místnosti.
 */
export function PlanPicker({ rooms, width, height, roomId, handles, active, onActive, onMove, screen, on }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<string | null>(null);
  const host = rooms.find((r) => r.id === roomId);

  const toPlan = (e: { clientX: number; clientY: number }) => {
    const box = svgRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - box.left) / box.width) * width, y: ((e.clientY - box.top) / box.height) * height };
  };
  const place = (id: string, e: { clientX: number; clientY: number }) => {
    const p = toPlan(e);
    const m = 6;
    const x = host ? Math.min(Math.max(p.x, host.x + m), host.x + host.w - m) : p.x;
    const y = host ? Math.min(Math.max(p.y, host.y + m), host.y + host.h - m) : p.y;
    onMove(id, round(x), round(y));
  };

  /** Ke kterému bodu se klepnutí vztahuje: nejbližší ze všech (tažení se chytí bodu, na který se sáhlo). */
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
    // klepnutí daleko od všech bodů přesune vybraný, blízko bodu se vybere ten
    return bestD <= 22 ? best : active;
  };

  const byId = (id: string) => handles.find((h) => h.id === id);
  const sc = screen ? { s: byId(screen.start), e: byId(screen.end), i: byId(screen.icon) } : undefined;
  const glow =
    sc?.s && sc.e && sc.i
      ? glowPath({ entity: "", x: sc.i.x, y: sc.i.y, screen: { x1: sc.s.x, y1: sc.s.y, x2: sc.e.x, y2: sc.e.y } }, 70, 120)
      : undefined;

  return (
    <svg
      ref={svgRef}
      className="plan-picker"
      viewBox={`0 0 ${width} ${height}`}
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
          <rect x={r.x + 1} y={r.y + 1} width={r.w - 2} height={r.h - 2} rx={6} />
          <text x={r.x + 8} y={r.y + 18}>
            {r.name}
          </text>
          {(r.fixtures ?? []).map((f) => (
            <circle key={f.entity} className="plan-picker-fixture" cx={f.x} cy={f.y} r={3.5} />
          ))}
        </g>
      ))}
      {glow && <path className={`plan-picker-glow${on ? " plan-picker-glow--on" : ""}`} d={glow} />}
      {sc?.s && sc.e && <line className="plan-picker-screen" x1={sc.s.x} y1={sc.s.y} x2={sc.e.x} y2={sc.e.y} />}
      {handles.map((h) => (
        <g key={h.id} className={`plan-picker-handle${h.id === active ? " plan-picker-handle--active" : ""}`} transform={`translate(${h.x} ${h.y})`}>
          <circle r={h.icon ? 15 : 8} />
          {h.icon && (
            <g transform="translate(-9 -9)" color="#fff">
              <Icon name={h.icon} size={18} strokeWidth={1.8} />
            </g>
          )}
        </g>
      ))}
    </svg>
  );
}

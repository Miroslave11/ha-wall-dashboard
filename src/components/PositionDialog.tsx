import { useEffect, useRef, useState } from "react";
import type { RoomConfig } from "../config/types";
import { clampToRoom } from "../utils/roomExtras";
import { Icon, type IconName } from "./Icon";
import { PlanPicker, type PickerHandle } from "./PlanPicker";

/** Krok posunu šipkami v souřadnicích půdorysu. */
const STEPS = [1, 5, 20] as const;

export interface PositionPoint {
  id: string;
  label: string;
  x: number;
  y: number;
  icon?: IconName;
}

export interface PositionResult {
  points: Record<string, { x: number; y: number }>;
  /** Délka a směr LED pásku (jen když je v dialogu `strip`). */
  strip?: { length: number; vertical: boolean };
}

interface Props {
  title: string;
  room: RoomConfig;
  rooms: RoomConfig[];
  width: number;
  height: number;
  /** Body k nastavení (ikona; u televize ještě začátek a konec obrazovky). */
  points: PositionPoint[];
  /** Televize: body `start`, `end` a `icon` tvoří obrazovku a její záři. */
  screen?: boolean;
  /** LED pásek: bod `pos` je jeho levý (u svislého horní) konec. */
  strip?: { length: number; vertical: boolean };
  /** Svítí? (záře televize v náhledu) */
  on?: boolean;
  /** Volitelné „Automaticky“ (např. ikona topení bez vlastní polohy). */
  onAuto?: () => void;
  onApply: (r: PositionResult) => void;
  onClose: () => void;
}

/** Číselné pole souřadnice. */
function Num({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="field field--num">
      <span className="field-label">{label}</span>
      <input
        className="input"
        type="number"
        inputMode="numeric"
        value={value}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (e.target.value !== "" && Number.isFinite(v)) onChange(Math.round(v));
        }}
      />
    </label>
  );
}

/**
 * Okno „Upravit polohu“: náhled půdorysu (klepnutí / tažení), čísla, šipky pro posun o 1, 5 nebo 20
 * a nápověda. Změny se projeví až po „Použít polohu“, „Zrušit“ nechá původní hodnoty.
 */
export function PositionDialog({ title, room, rooms, width, height, points, screen, strip, on, onAuto, onApply, onClose }: Props) {
  const [pts, setPts] = useState<PositionPoint[]>(points);
  const [stripState, setStripState] = useState(strip);
  const [active, setActive] = useState(points[0]?.id ?? "");
  const [step, setStep] = useState<(typeof STEPS)[number]>(1);
  const [zoom, setZoom] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const cur = pts.find((p) => p.id === active) ?? pts[0];

  const move = (id: string, x: number, y: number) => {
    const c = clampToRoom(room, x, y);
    setPts((all) => all.map((p) => (p.id === id ? { ...p, x: c.x, y: c.y } : p)));
  };
  const nudge = (dx: number, dy: number) => cur && move(cur.id, cur.x + dx * step, cur.y + dy * step);

  // Escape zavře okno, šipky na klávesnici posouvají vybraný bod (mimo číselná pole)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if ((e.target as HTMLElement).tagName === "INPUT") return;
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (d) {
        e.preventDefault();
        nudge(d[0], d[1]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => box.current?.focus(), []);

  const handles: PickerHandle[] = pts;
  const apply = () =>
    onApply({
      points: Object.fromEntries(pts.map((p) => [p.id, { x: p.x, y: p.y }])),
      strip: stripState,
    });

  return (
    <div className="picker-backdrop" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="picker pos-dialog" ref={box} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className="picker-head">
          <h2 className="picker-title">{title}</h2>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="Zavřít bez uložení polohy">
            <Icon name="close" size={20} />
          </button>
        </div>

        {pts.length > 1 && (
          <div className="seg" role="group" aria-label="Který bod přesouváte">
            {pts.map((p) => (
              <button key={p.id} type="button" className={`btn-pill${p.id === active ? " btn-pill--active" : ""}`} aria-pressed={p.id === active} onClick={() => setActive(p.id)}>
                {p.label}
              </button>
            ))}
          </div>
        )}

        <div className="pos-body">
          <div className="pos-plan">
            <PlanPicker
              rooms={rooms}
              width={width}
              height={height}
              roomId={room.id}
              handles={handles}
              active={cur?.id ?? ""}
              onActive={setActive}
              onMove={move}
              screen={screen ? { start: "start", end: "end", icon: "icon" } : undefined}
              strip={stripState ? { handle: "pos", ...stripState } : undefined}
              on={on}
              zoom={zoom}
            />
            <label className="field field--check">
              <input type="checkbox" checked={zoom} onChange={(e) => setZoom(e.target.checked)} />
              <span>Přiblížit na místnost „{room.name}“ (s mřížkou po 20)</span>
            </label>
          </div>

          <div className="pos-side">
            {cur && (
              <div className="form-row pos-xy">
                <Num label="Poloha X" value={cur.x} onChange={(v) => move(cur.id, v, cur.y)} />
                <Num label="Poloha Y" value={cur.y} onChange={(v) => move(cur.id, cur.x, v)} />
              </div>
            )}
            {stripState && (
              <div className="form-row pos-xy">
                <Num label="Délka" value={stripState.length} onChange={(v) => setStripState({ ...stripState, length: Math.max(1, v) })} />
                <label className="field field--check pos-vertical">
                  <input type="checkbox" checked={stripState.vertical} onChange={(e) => setStripState({ ...stripState, vertical: e.target.checked })} />
                  <span>Svisle</span>
                </label>
              </div>
            )}

            <div className="field">
              <span className="field-label">Posun šipkami o</span>
              <div className="pos-ctrl">
                <div className="seg" role="group" aria-label="Velikost kroku">
                  {STEPS.map((s) => (
                    <button key={s} type="button" className={`btn-pill${s === step ? " btn-pill--active" : ""}`} aria-pressed={s === step} onClick={() => setStep(s)}>
                      {s}
                    </button>
                  ))}
                </div>
                <div className="pos-pad" role="group" aria-label="Posun vybraného bodu">
                  <button type="button" className="icon-btn pos-up" aria-label="Posunout nahoru" onClick={() => nudge(0, -1)}>
                    <Icon name="chevronUp" size={20} />
                  </button>
                  <button type="button" className="icon-btn pos-left" aria-label="Posunout doleva" onClick={() => nudge(-1, 0)}>
                    <Icon name="chevronLeft" size={20} />
                  </button>
                  <button type="button" className="icon-btn pos-right" aria-label="Posunout doprava" onClick={() => nudge(1, 0)}>
                    <Icon name="chevronRight" size={20} />
                  </button>
                  <button type="button" className="icon-btn pos-down" aria-label="Posunout dolů" onClick={() => nudge(0, 1)}>
                    <Icon name="chevronDown" size={20} />
                  </button>
                </div>
              </div>
            </div>

            <div className="pos-help">
              <strong>Nápověda</strong>
              <ul>
                <li>Klepněte do náhledu, nebo bod přetáhněte. Souřadnice se doplní samy.</li>
                <li>Bod zůstane uvnitř místnosti {room.name || "místnost"} (X {room.x}–{room.x + room.w}, Y {room.y}–{room.y + room.h}).</li>
                <li>Jemně posunete šipkami (i na klávesnici) o zvolený krok, přesně čísly.</li>
                {screen && <li>Televize: vyberte bod nahoře. Záře míří na tu stranu obrazovky, kde je ikona, ikonu tedy dejte před televizi.</li>}
                {stripState && <li>LED pásek: bod je jeho levý (u svislého horní) konec. Pásek na stěně dejte na vnitřní hranu stěny, tedy 4 od okraje místnosti.</li>}
              </ul>
            </div>
          </div>
        </div>

        <div className="pos-foot">
          {onAuto && (
            <button className="btn-pill" type="button" onClick={onAuto}>
              Automaticky
            </button>
          )}
          <span className="pos-foot-gap" />
          <button className="btn-pill" type="button" onClick={onClose}>
            Zrušit
          </button>
          <button className="btn-pill btn-pill--primary" type="button" onClick={apply}>
            <Icon name="check" size={18} /> Použít polohu
          </button>
        </div>
      </div>
    </div>
  );
}

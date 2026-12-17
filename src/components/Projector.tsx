import { useId } from "react";
import type { ProjectorConfig } from "../config/types";
import { useHass } from "../ha/HassContext";
import { useLongPress } from "../hooks/useLongPress";
import { glowPath, isProjectorOn, screenCenter, screenLength } from "../utils/projector";
import { Icon } from "./Icon";

/** Minimální dotykový cíl v px. */
const TOUCH = 44;

/**
 * Televize domácího kina (`floorplan.projector`): obrazovka v půdorysu a zapnutá září do místnosti.
 * Světlo mění barvu ve střizích jako při sledování (CSS `tv-scene`) a jemně mihotá (`tv-flicker`).
 * Vypnutá je jen tmavá obrazovka bez animací. Vrstva leží přes celý půdorys a nezachytává dotyky.
 */
export function TvGlow({ projector, width, height }: { projector: ProjectorConfig; width: number; height: number }) {
  const { entities } = useHass();
  const on = isProjectorOn(entities[projector.entity]?.state);
  const gid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const c = screenCenter(projector);
  const { x1, y1, x2, y2 } = projector.screen;
  const len = screenLength(projector);
  const near = { half: len / 2, depth: len * 0.85 };
  const far = { half: len * 0.8, depth: len * 1.7 };

  return (
    <svg className={`tv-layer${on ? " tv-layer--on" : ""}`} width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <defs>
        <radialGradient id={`${gid}-near`} gradientUnits="userSpaceOnUse" cx={c.x} cy={c.y} r={near.depth}>
          <stop offset="0" stopColor="currentColor" stopOpacity="0.5" />
          <stop offset="0.5" stopColor="currentColor" stopOpacity="0.18" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${gid}-far`} gradientUnits="userSpaceOnUse" cx={c.x} cy={c.y} r={far.depth}>
          <stop offset="0" stopColor="currentColor" stopOpacity="0.2" />
          <stop offset="0.6" stopColor="currentColor" stopOpacity="0.06" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className="tv-light">
        {/* rozptýlené světlo v místnosti a jasnější záře u obrazovky */}
        <path className="tv-ambient" d={glowPath(projector, far.half, far.depth)} fill={`url(#${gid}-far)`} />
        <path className="tv-pool" d={glowPath(projector, near.half, near.depth)} fill={`url(#${gid}-near)`} />
        <line className="tv-screen-glow" x1={x1} y1={y1} x2={x2} y2={y2} />
      </g>
      <line className="tv-screen" x1={x1} y1={y1} x2={x2} y2={y2} />
    </svg>
  );
}

/**
 * Ikona televize jako tlačítko v půdorysu: klepnutím se kino zapne / vypne,
 * dlouhým stiskem (je-li `onDetail`) se otevře přehrávač Právě hraje.
 */
export function TvControl({ projector, onToggle, onDetail }: { projector: ProjectorConfig; onToggle: (entity: string) => void; onDetail?: () => void }) {
  const { entities } = useHass();
  const on = isProjectorOn(entities[projector.entity]?.state);
  const label = projector.name ?? String(entities[projector.entity]?.attributes.friendly_name ?? "Domácí kino");
  const lp = useLongPress(() => onDetail?.());

  return (
    <button
      type="button"
      className={`fixture tv-btn${on ? " tv-btn--on" : ""}`}
      style={{ left: projector.x - TOUCH / 2, top: projector.y - TOUCH / 2, width: TOUCH, height: TOUCH }}
      {...(onDetail ? lp.bind : {})}
      onClick={lp.click(() => onToggle(projector.entity))}
      aria-pressed={on}
      aria-label={`${label}, ${on ? "zapnuto" : "vypnuto"}${onDetail ? "; dlouhým stiskem přehrávač" : ""}`}
    >
      <span className="tv-ico" aria-hidden="true">
        <Icon name="tv" size={20} strokeWidth={1.7} />
      </span>
    </button>
  );
}

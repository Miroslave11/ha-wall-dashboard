import type { DashboardConfig, ProjectorConfig, RoomConfig, TreeConfig } from "../config/types";

/*
 * Vánoční stromek a televize jsou vlastnost místnosti (`rooms[].tree`, `rooms[].projector`), upravují se
 * v Nastavení → Místnosti. Starší konfigurace je měla v souboru na úrovni `floorplan`; tam se čtou dál,
 * dokud se nastavení neuloží.
 */

type Floorplan = DashboardConfig["floorplan"];

/** Vzdálenost bodu od obdélníku místnosti (0 = uvnitř). */
function distanceToRoom(r: RoomConfig, x: number, y: number): number {
  const dx = Math.max(r.x - x, 0, x - (r.x + r.w));
  const dy = Math.max(r.y - y, 0, y - (r.y + r.h));
  return Math.hypot(dx, dy);
}

/** Místnost, ve které bod leží, jinak nejbližší (kdyby ležel mimo). */
export function roomAt<R extends RoomConfig>(rooms: R[], x: number, y: number): R | undefined {
  let best: R | undefined;
  let bestD = Infinity;
  for (const r of rooms) {
    const d = distanceToRoom(r, x, y);
    if (d < bestD) {
      best = r;
      bestD = d;
    }
  }
  return best;
}

/**
 * Stromek a televize z `floorplan` převede do místností (kopie), pokud je žádná místnost ještě nemá.
 * Co se nepodařilo převést (žádné místnosti), vrátí v `tree` / `projector`.
 */
export function attachFileExtras(
  rooms: RoomConfig[],
  fp: Pick<Floorplan, "tree" | "projector">,
): { rooms: RoomConfig[]; tree?: TreeConfig; projector?: ProjectorConfig } {
  const out = rooms.map((r) => ({ ...r }));
  let tree = fp.tree;
  let projector = fp.projector;
  if (tree && !out.some((r) => r.tree)) {
    const host = roomAt(out, tree.x, tree.y);
    if (host) {
      host.tree = tree;
      tree = undefined;
    }
  }
  if (projector && !out.some((r) => r.projector)) {
    const host = roomAt(out, projector.x, projector.y);
    if (host) {
      host.projector = projector;
      projector = undefined;
    }
  }
  return { rooms: out, tree, projector };
}

/** Stromek v půdorysu: z místnosti, jinak ze souboru. */
export function planTree(fp: Pick<Floorplan, "rooms" | "tree">): TreeConfig | undefined {
  return fp.rooms.find((r) => r.tree?.entity)?.tree ?? fp.tree;
}

/** Televize (domácí kino) v půdorysu: z místnosti, jinak ze souboru. */
export function planProjector(fp: Pick<Floorplan, "rooms" | "projector">): ProjectorConfig | undefined {
  return fp.rooms.find((r) => r.projector?.entity)?.projector ?? fp.projector;
}

/** Omezí bod do obdélníku místnosti (s malým okrajem od zdi). */
export function clampToRoom(r: Pick<RoomConfig, "x" | "y" | "w" | "h">, x: number, y: number, margin = 6): { x: number; y: number } {
  const clamp = (v: number, lo: number, hi: number) => Math.round(Math.min(Math.max(v, lo), Math.max(lo, hi)));
  return { x: clamp(x, r.x + margin, r.x + r.w - margin), y: clamp(y, r.y + margin, r.y + r.h - margin) };
}

/** Výchozí stromek: střed místnosti. */
export function newTree(r: RoomConfig, entity: string): TreeConfig {
  return { entity, x: Math.round(r.x + r.w / 2), y: Math.round(r.y + r.h / 2) };
}

/** Výchozí televize: obrazovka u pravé stěny, ikona kousek před ní. */
export function newProjector(r: RoomConfig, entity: string): ProjectorConfig {
  const wall = Math.round(r.x + r.w - 6);
  const cy = Math.round(r.y + r.h / 2);
  const half = Math.round(Math.min(r.h / 4, 45));
  return { entity, x: Math.round(Math.max(r.x + 10, wall - 40)), y: cy, screen: { x1: wall, y1: cy - half, x2: wall, y2: cy + half } };
}

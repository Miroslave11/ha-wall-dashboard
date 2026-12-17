import type { ProjectorConfig } from "../config/types";

/*
 * Domácí kino v půdorysu (`floorplan.projector`). Dříve projektor s plátnem, dnes televize:
 * `screen` je obrazovka televize, `x`/`y` tlačítko; záře z obrazovky míří na stranu tlačítka (do místnosti).
 */

/** Běží? (entita kina je ve stavu "on") */
export function isProjectorOn(state: string | undefined): boolean {
  return state === "on";
}

/** Střed obrazovky. */
export function screenCenter(p: ProjectorConfig): { x: number; y: number } {
  const { x1, y1, x2, y2 } = p.screen;
  return { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
}

/** Délka obrazovky v souřadnicích půdorysu. */
export function screenLength(p: ProjectorConfig): number {
  const { x1, y1, x2, y2 } = p.screen;
  return Math.hypot(x2 - x1, y2 - y1);
}

/**
 * Záře televize do místnosti: půlelipsa nad obrazovkou (SVG `d`). `half` = polovina šířky
 * podél obrazovky, `depth` = dosah do místnosti. Vypoukne se na stranu tlačítka (`x`, `y`).
 */
export function glowPath(p: ProjectorConfig, half: number, depth: number): string {
  const { x1, y1, x2, y2 } = p.screen;
  const len = screenLength(p) || 1;
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const c = screenCenter(p);
  const ax = c.x - ux * half;
  const ay = c.y - uy * half;
  const bx = c.x + ux * half;
  const by = c.y + uy * half;
  const angle = (Math.atan2(uy, ux) * 180) / Math.PI;
  // na které straně obrazovky je tlačítko (vektorový součin), podle toho směr oblouku
  const cross = (x2 - x1) * (p.y - y1) - (y2 - y1) * (p.x - x1);
  const sweep = cross < 0 ? 1 : 0;
  const r = (n: number) => Math.round(n * 10) / 10;
  return `M${r(ax)} ${r(ay)}A${r(half)} ${r(depth)} ${r(angle)} 0 ${sweep} ${r(bx)} ${r(by)}Z`;
}

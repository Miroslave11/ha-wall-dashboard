import type { HistorySpec } from "../components/HistoryModal";

/** Hlavní obrazovky mobilní aplikace (spodní lišta). */
export type MobileTab = "home" | "heating" | "garden" | "devices" | "settings";

export const MOBILE_TABS: readonly MobileTab[] = ["home", "heating", "garden", "devices", "settings"];

/** Okno vysunuté nad obrazovkou. Nese jen ID, ne celé objekty z configu: ukládá se do historie prohlížeče. */
export type MobileSheet =
  | { kind: "lights"; roomId: string; focus?: string }
  | { kind: "heater"; entity: string; name: string }
  | { kind: "plan"; entity: string }
  | { kind: "history"; spec: HistorySpec }
  | { kind: "vacuum" }
  | { kind: "alerts" }
  | { kind: "widgets"; focus?: number };

export interface NavState {
  tab: MobileTab;
  sheet?: MobileSheet;
}

export const HOME: NavState = { tab: "home" };

/** Stav z `history.state`; cokoli neznámého (první načtení, návrat z přihlášení) = Domů. */
export function parseNav(raw: unknown): NavState {
  if (!raw || typeof raw !== "object") return HOME;
  const r = raw as Partial<NavState>;
  if (!r.tab || !MOBILE_TABS.includes(r.tab)) return HOME;
  const sheet = r.sheet && typeof r.sheet === "object" && typeof r.sheet.kind === "string" ? r.sheet : undefined;
  return sheet ? { tab: r.tab, sheet } : { tab: r.tab };
}

/**
 * Jak přejít na jinou obrazovku, aby tlačítko Zpět v Androidu vedlo vždy nejdřív na Domů a pak z aplikace ven:
 * z Domů se přidá záznam, mezi ostatními se nahradí, na Domů se vrací zpět.
 */
export function tabStep(from: MobileTab, to: MobileTab): "none" | "push" | "replace" | "back" {
  if (from === to) return "none";
  if (from === "home") return "push";
  return to === "home" ? "back" : "replace";
}

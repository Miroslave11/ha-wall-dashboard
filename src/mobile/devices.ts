import type { HassEntity } from "home-assistant-js-websocket";

/** Stavy programu spotřebiče (Home Connect a podobné integrace) česky. */
const APPLIANCE_STATES: Record<string, string> = {
  inactive: "Vypnuto",
  off: "Vypnuto",
  standby: "Vypnuto",
  ready: "Připraveno",
  idle: "Připraveno",
  delayedstart: "Odložený start",
  run: "Běží",
  running: "Běží",
  on: "Zapnuto",
  pause: "Pozastaveno",
  paused: "Pozastaveno",
  finished: "Hotovo",
  actionrequired: "Vyžaduje zásah",
  error: "Chyba",
  fault: "Chyba",
  aborting: "Přerušuje se",
  unavailable: "Nedostupné",
  unknown: "Neznámý stav",
};

/** Popis stavu spotřebiče; neznámý stav se ukáže tak, jak přišel z HA. */
export function applianceLabel(e: HassEntity | undefined, doneStates?: string[]): string {
  if (!e) return "Nedostupné";
  if (doneStates?.includes(e.state)) return "Hotovo";
  return APPLIANCE_STATES[e.state.toLowerCase().replace(/_/g, "")] ?? e.state;
}

/** Okno, dveře nebo dvířka: true = otevřeno, null = stav není známý. */
export function isOpen(e: HassEntity | undefined): boolean | null {
  if (!e || e.state === "unavailable" || e.state === "unknown") return null;
  return ["on", "open", "opened"].includes(e.state);
}

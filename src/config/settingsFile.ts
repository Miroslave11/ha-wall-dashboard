/**
 * Záloha nastavení z aplikace do souboru (Nastavení → Připojení → Záloha nastavení).
 * Soubor je JSON s obálkou { app, appVersion, exported, settings }; při nahrání se přijme
 * i holé nastavení (obsah klíče `ha-wall-dashboard` z HA).
 */
import type { UserSettings } from "./types";
import { parseUserSettings } from "./userSettings";

const APP_ID = "ha-wall-dashboard";

export interface SettingsFile {
  app: typeof APP_ID;
  /** Verze aplikace, ze které záloha pochází (jen pro informaci). */
  appVersion: string;
  /** Čas zálohy (ISO). */
  exported: string;
  settings: UserSettings;
}

/** Obsah souboru se zálohou (odsazený JSON, aby šel číst a upravit v editoru). */
export function serializeSettingsFile(settings: UserSettings, appVersion: string, now: Date): string {
  const file: SettingsFile = { app: APP_ID, appVersion, exported: now.toISOString(), settings };
  return JSON.stringify(file, null, 2) + "\n";
}

/** Název souboru se zálohou, např. `ha-wall-dashboard-nastaveni-2026-12-17.json` (místní datum). */
export function settingsFileName(now: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${APP_ID}-nastaveni-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
}

export type ParsedSettingsFile = { ok: true; settings: UserSettings; exported: string | null } | { ok: false; error: string };

/** Přečte soubor se zálohou. Chyba = česká hláška pro uživatele. */
export function parseSettingsFile(text: string): ParsedSettingsFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "Soubor není platný JSON." };
  }
  const obj = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  if (obj && "settings" in obj) {
    if (obj.app !== APP_ID) return { ok: false, error: "Soubor není záloha nastavení tohoto dashboardu." };
    const settings = parseUserSettings(obj.settings);
    if (!settings) return { ok: false, error: "Záloha má neznámý nebo poškozený formát nastavení." };
    return { ok: true, settings, exported: typeof obj.exported === "string" ? obj.exported : null };
  }
  const settings = parseUserSettings(raw);
  if (!settings) return { ok: false, error: "Soubor není záloha nastavení tohoto dashboardu." };
  return { ok: true, settings, exported: null };
}

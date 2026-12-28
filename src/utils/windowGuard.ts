/**
 * Hlídání otevřeného okna: samotné vyhodnocení běží v Home Assistantu (Node-RED nebo automatizace),
 * dashboard jen nastavuje jeho meze v pomocnících input_number.
 */
import type { AlertsConfig } from "../config/types";

export type WindowGuardKey = keyof NonNullable<AlertsConfig["windowGuard"]>;

export interface WindowGuardField {
  key: WindowGuardKey;
  label: string;
  unit: string;
  /** Výchozí entita pomocníka (přepíše ji `alerts.windowGuard`). */
  entity: string;
  /** Meze pro případ, že je entita neuvádí v atributech. */
  min: number;
  max: number;
  step: number;
  /** Výchozí (doporučená) hodnota. */
  initial: number;
}

export const WINDOW_GUARD_FIELDS: WindowGuardField[] = [
  { key: "drop", label: "Pokles teploty alespoň o", unit: "°C", entity: "input_number.okno_pokles", min: 0.5, max: 10, step: 0.5, initial: 2 },
  { key: "minutes", label: "Během", unit: "min", entity: "input_number.okno_minuty", min: 5, max: 30, step: 1, initial: 15 },
  { key: "outdoorBelow", label: "Jen když je venku pod", unit: "°C", entity: "input_number.okno_venku_pod", min: -10, max: 25, step: 1, initial: 12 },
];

/** Posune hodnotu o krok a udrží ji v mezích (bez chyb zaokrouhlení). */
export function stepValue(value: number, direction: 1 | -1, min: number, max: number, step: number): number {
  const next = Math.round((value + direction * step) * 1000) / 1000;
  return Math.min(max, Math.max(min, next));
}

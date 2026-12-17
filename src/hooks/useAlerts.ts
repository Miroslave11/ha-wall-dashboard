import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useConfig, useHass } from "../ha/HassContext";
import { alertKey, applyDelays, collectAlerts, parseDismissed, pruneDismissed, visibleAlerts, type Alert, type DismissedAlerts } from "../utils/alerts";
import { useForecast } from "./useForecast";

/**
 * Klíč dat uživatele v HA (frontend/set_user_data): zavřená upozornění jsou společná
 * pro všechna zařízení přihlášená stejným uživatelem HA (v demu localStorage).
 */
export const DISMISSED_ALERTS_KEY = "ha-wall-dashboard-dismissed-alerts";
/** Dřívější uložení jen v tabletu (do verze 1.5.0), po startu se smaže. */
const LEGACY_LOCAL_KEY = "ha-wall-dashboard:dismissed-alerts";

export interface AlertsState {
  /** Aktivní upozornění, která nikdo nezavřel. */
  alerts: Alert[];
  /** Zavře upozornění na všech zařízeních. */
  dismiss: (a: Alert) => void;
}

/**
 * Aktuální upozornění pro horní lištu. `now` (hodiny z App) zajistí přepočet dob trvání
 * a zpožděných upozornění i bez změny entit. Zavřené upozornění zůstane skryté, dokud trvá;
 * když pomine (déle než 30 min) a objeví se znovu, ukáže se.
 */
export function useAlerts(now: Date): AlertsState {
  const cfg = useConfig();
  const { entities, client } = useHass();
  const forecastOn = cfg.alerts?.forecast !== false;
  const hourly = useForecast(forecastOn ? cfg.weather?.entity : undefined, "hourly");
  const firstSeen = useRef(new Map<string, number>());
  const lastSeen = useRef(new Map<string, number>());
  const since = useRef(Date.now());
  const [dismissed, setDismissed] = useState<DismissedAlerts>({});
  const [loaded, setLoaded] = useState(false);
  const dismissedRef = useRef(dismissed);
  dismissedRef.current = dismissed;
  const minute = Math.floor(now.getTime() / 60_000);

  // zavřená upozornění z HA, včetně změn z ostatních zařízení
  useEffect(() => {
    if (!client) return;
    try {
      localStorage.removeItem(LEGACY_LOCAL_KEY);
    } catch {
      /* bez localStorage nic */
    }
    return client.subscribeUserData<unknown>(DISMISSED_ALERTS_KEY, (v) => {
      setDismissed(parseDismissed(v));
      setLoaded(true);
    });
  }, [client]);

  const save = useCallback(
    (next: DismissedAlerts) => {
      dismissedRef.current = next;
      setDismissed(next);
      client?.saveUserData(DISMISSED_ALERTS_KEY, Object.keys(next).length ? next : null).catch((err) => {
        console.warn("Zavřená upozornění se nepodařilo uložit do HA", err);
      });
    },
    [client],
  );

  const all = useMemo(() => {
    const t = minute * 60_000;
    return applyDelays(collectAlerts(cfg, entities, hourly, t), firstSeen.current, t);
  }, [cfg, entities, hourly, minute]);

  const visible = useMemo(() => visibleAlerts(all, dismissed), [all, dismissed]);

  // zapomenout zavřená, která už dlouho nejsou aktivní (ukládá se jen při změně)
  useEffect(() => {
    if (!loaded) return;
    const next = pruneDismissed(dismissed, new Set(all.map(alertKey)), lastSeen.current, since.current, minute * 60_000);
    if (next) save(next);
  }, [all, dismissed, loaded, minute, save]);

  const dismiss = useCallback((a: Alert) => save({ ...dismissedRef.current, [alertKey(a)]: Date.now() }), [save]);

  return { alerts: visible, dismiss };
}

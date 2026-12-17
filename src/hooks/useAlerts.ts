import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useConfig, useHass } from "../ha/HassContext";
import { alertKey, applyDelays, collectAlerts, parseDismissed, splitDismissed, type Alert, type DismissedAlerts } from "../utils/alerts";
import { useForecast } from "./useForecast";

/** Klíč v localStorage: zavřená upozornění se pamatují v tabletu (i po obnovení stránky). */
const DISMISSED_KEY = "ha-wall-dashboard:dismissed-alerts";

function loadDismissed(): DismissedAlerts {
  try {
    return parseDismissed(localStorage.getItem(DISMISSED_KEY));
  } catch {
    return {};
  }
}

function saveDismissed(d: DismissedAlerts) {
  try {
    if (Object.keys(d).length) localStorage.setItem(DISMISSED_KEY, JSON.stringify(d));
    else localStorage.removeItem(DISMISSED_KEY);
  } catch {
    /* bez localStorage platí zavření jen do obnovení stránky */
  }
}

export interface AlertsState {
  /** Aktivní upozornění, která uživatel nezavřel. */
  alerts: Alert[];
  /** Aktivní, ale zavřená upozornění. */
  hidden: Alert[];
  dismiss: (a: Alert) => void;
  /** Znovu ukáže všechna zavřená upozornění. */
  restoreAll: () => void;
}

/**
 * Aktuální upozornění pro horní lištu. `now` (hodiny z App) zajistí přepočet dob trvání
 * a zpožděných upozornění i bez změny entit. Zavřené upozornění zůstane skryté, dokud trvá;
 * když pomine (déle než 30 min) a objeví se znovu, ukáže se.
 */
export function useAlerts(now: Date): AlertsState {
  const cfg = useConfig();
  const { entities } = useHass();
  const forecastOn = cfg.alerts?.forecast !== false;
  const hourly = useForecast(forecastOn ? cfg.weather?.entity : undefined, "hourly");
  const firstSeen = useRef(new Map<string, number>());
  const [dismissed, setDismissed] = useState<DismissedAlerts>(loadDismissed);
  const minute = Math.floor(now.getTime() / 60_000);

  const all = useMemo(() => {
    const t = minute * 60_000;
    return applyDelays(collectAlerts(cfg, entities, hourly, t), firstSeen.current, t);
  }, [cfg, entities, hourly, minute]);

  const split = useMemo(() => splitDismissed(all, dismissed, minute * 60_000), [all, dismissed, minute]);

  // obnovené časy posledního výskytu ukládat nejvýš jednou za minutu (při přepočtu)
  useEffect(() => saveDismissed(split.next), [split.next]);

  const dismiss = useCallback((a: Alert) => {
    setDismissed((d) => {
      const next = { ...d, [alertKey(a)]: Date.now() };
      saveDismissed(next);
      return next;
    });
  }, []);

  const restoreAll = useCallback(() => {
    saveDismissed({});
    setDismissed({});
  }, []);

  return { alerts: split.visible, hidden: split.hidden, dismiss, restoreAll };
}

import { useMemo, useRef } from "react";
import { useConfig, useHass } from "../ha/HassContext";
import { applyDelays, collectAlerts, type Alert } from "../utils/alerts";
import { useForecast } from "./useForecast";

/**
 * Aktuální upozornění pro horní lištu. `now` (hodiny z App) zajistí přepočet dob trvání
 * a zpožděných upozornění i bez změny entit.
 */
export function useAlerts(now: Date): Alert[] {
  const cfg = useConfig();
  const { entities } = useHass();
  const forecastOn = cfg.alerts?.forecast !== false;
  const hourly = useForecast(forecastOn ? cfg.weather?.entity : undefined, "hourly");
  const firstSeen = useRef(new Map<string, number>());
  const minute = Math.floor(now.getTime() / 60_000);

  return useMemo(() => {
    const t = minute * 60_000;
    return applyDelays(collectAlerts(cfg, entities, hourly, t), firstSeen.current, t);
  }, [cfg, entities, hourly, minute]);
}

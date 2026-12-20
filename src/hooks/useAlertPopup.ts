import { useCallback, useEffect, useRef, useState } from "react";
import { useConfig } from "../ha/HassContext";
import { alertKey, mergePopup, parseDismissed, popupEligible, pruneDismissed, type Alert, type DismissedAlerts } from "../utils/alerts";

/** Potvrzená upozornění jsou jen v tomto zařízení (každý tablet potvrzuje sám). */
const ACKED_KEY = "ha-wall-dashboard:acked-alerts";

function loadAcked(): DismissedAlerts {
  try {
    return parseDismissed(JSON.parse(localStorage.getItem(ACKED_KEY) ?? "null"));
  } catch {
    return {};
  }
}

function storeAcked(v: DismissedAlerts) {
  try {
    if (Object.keys(v).length) localStorage.setItem(ACKED_KEY, JSON.stringify(v));
    else localStorage.removeItem(ACKED_KEY);
  } catch {
    /* bez localStorage se potvrzení pamatuje jen do obnovení stránky */
  }
}

export interface AlertPopupState {
  /** Upozornění v okně na celou obrazovku (prázdné = okno se neukazuje). */
  items: Alert[];
  /** Potvrzení uživatelem: okno se zavře a tato upozornění už nevyskočí, dokud nepominou a nenastanou znovu. */
  confirm: () => void;
}

/**
 * Okno na celou obrazovku pro nová upozornění. Žádný časovač: okno trvá, dokud ho uživatel nepotvrdí.
 * `quiet` (Nastavení, noční černá obrazovka) zadrží běžná upozornění, kritické poplachy vyskočí vždy.
 * Zadržená se ukážou, až `quiet` skončí.
 */
export function useAlertPopup(alerts: Alert[], now: Date, quiet: boolean): AlertPopupState {
  const popup = useConfig().alerts?.popup;
  const [open, setOpen] = useState<Alert[]>([]);
  const [acked, setAcked] = useState<DismissedAlerts>(loadAcked);
  const ackedRef = useRef(acked);
  ackedRef.current = acked;
  const lastSeen = useRef(new Map<string, number>());
  const since = useRef(Date.now());
  const minute = Math.floor(now.getTime() / 60_000);

  // nová upozornění do okna
  useEffect(() => {
    const fresh = alerts.filter((a) => popupEligible(a, popup) && !(alertKey(a) in acked) && (a.critical || !quiet));
    if (fresh.length) setOpen((cur) => mergePopup(cur, fresh));
  }, [alerts, acked, popup, quiet]);

  // potvrzení pominulých upozornění se po čase zapomenou, aby vyskočila znovu, až nastanou znovu
  useEffect(() => {
    const next = pruneDismissed(acked, new Set(alerts.map(alertKey)), lastSeen.current, since.current, minute * 60_000);
    if (next) {
      setAcked(next);
      storeAcked(next);
    }
  }, [alerts, acked, minute]);

  const confirm = useCallback(() => {
    const t = Date.now();
    const next = { ...ackedRef.current, ...Object.fromEntries(open.map((a) => [alertKey(a), t])) };
    ackedRef.current = next;
    setAcked(next);
    storeAcked(next);
    setOpen([]);
  }, [open]);

  return { items: open, confirm };
}

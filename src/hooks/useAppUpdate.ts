import { useEffect, useRef } from "react";
import { fetchServerVersion, isNewVersion, VERSION_CHECK_MS } from "../utils/appVersion";

/**
 * Po nasazení nové verze (automatická aktualizace na NASu) stránku obnoví.
 * `canReload` = false odloží obnovení (např. v Nastavení s rozpracovanými změnami).
 */
export function useAppUpdate(canReload: boolean): void {
  const loaded = useRef<string | null>(null);
  const pending = useRef(false);
  const canReloadRef = useRef(canReload);
  canReloadRef.current = canReload;

  useEffect(() => {
    let alive = true;
    void fetchServerVersion().then((v) => {
      if (alive) loaded.current = v;
    });
    const id = window.setInterval(async () => {
      const latest = await fetchServerVersion();
      if (!alive) return;
      if (loaded.current === null) loaded.current = latest;
      else if (isNewVersion(loaded.current, latest)) pending.current = true;
      if (pending.current && canReloadRef.current) location.reload();
    }, VERSION_CHECK_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  // nová verze čekala, až uživatel odejde z Nastavení
  useEffect(() => {
    if (canReload && pending.current) location.reload();
  }, [canReload]);
}

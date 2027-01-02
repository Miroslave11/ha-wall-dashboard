import { useEffect, useState } from "react";
import { Icon } from "../components/Icon";
import { formatClock } from "../utils/format";
import { appUpdater, canSelfUpdate, describeUpdate, needsAttention, type UpdateStatus } from "./appUpdate";

/** Stav aktualizací; znovu se načte po návratu do aplikace (např. z povolení v systému). */
function useUpdateStatus() {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const run = async (action: () => Promise<UpdateStatus>) => {
    setBusy(true);
    setFailure(null);
    try {
      setStatus(await action());
    } catch (e) {
      console.error("Aktualizace aplikace selhala", e);
      setFailure(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!canSelfUpdate()) return;
    const load = () => {
      if (document.visibilityState === "visible") appUpdater.getStatus().then(setStatus, (e) => console.error("Stav aktualizací", e));
    };
    load();
    document.addEventListener("visibilitychange", load);
    return () => document.removeEventListener("visibilitychange", load);
  }, []);

  return { status, busy, failure, run };
}

/** Hlavní tlačítko podle stavu: povolit, nainstalovat, zkontrolovat. */
function UpdateButton({ status, busy, run }: { status: UpdateStatus } & Pick<ReturnType<typeof useUpdateStatus>, "busy" | "run">) {
  const { action } = describeUpdate(status);
  if (action === "allow") {
    return (
      <button type="button" className="btn-pill btn-pill--primary" onClick={() => void appUpdater.openPermission()}>
        <Icon name="check" size={18} /> Povolit aktualizace
      </button>
    );
  }
  if (action === "install") {
    return (
      <button type="button" className="btn-pill btn-pill--primary" disabled={busy} onClick={() => void run(appUpdater.install)}>
        <Icon name="download" size={18} /> {busy ? "Otevírám…" : "Nainstalovat"}
      </button>
    );
  }
  return (
    <button type="button" className="btn-pill" disabled={busy} onClick={() => void run(appUpdater.check)}>
      <Icon name="refresh" size={18} /> {busy ? "Kontroluji…" : "Zkontrolovat aktualizace"}
    </button>
  );
}

/** Nastavení → Připojení: aktualizace aplikace v telefonu. Ve webovém prohlížeči se neukazuje. */
export function AppUpdates() {
  const { status, busy, failure, run } = useUpdateStatus();
  if (!status) return null;
  return (
    <section className="form-section">
      <h2 className="form-section-title">Aktualizace aplikace</h2>
      <p className="hint">{describeUpdate(status).text}</p>
      {failure && <p className="form-error">{failure}</p>}
      <div className="btn-row">
        <UpdateButton status={status} busy={busy} run={run} />
        {status.checkedAt > 0 && <span className="hint">Zkontrolováno v {formatClock(new Date(status.checkedAt))}</span>}
      </div>
    </section>
  );
}

/** Domů: upozornění, jen když se aktualizace bez uživatele neobejde. */
export function UpdateBanner() {
  const { status, busy, failure, run } = useUpdateStatus();
  if (!status || !needsAttention(status)) return null;
  return (
    <section className="m-update glass">
      <p>{describeUpdate(status).text}</p>
      {failure && <p className="form-error">{failure}</p>}
      <UpdateButton status={status} busy={busy} run={run} />
    </section>
  );
}

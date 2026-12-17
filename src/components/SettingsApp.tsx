import { useEffect, useState } from "react";
import { APP_VERSION, fetchLatestRelease, fetchServerVersion, updateState, type ReleaseInfo } from "../utils/appVersion";
import { formatClock } from "../utils/format";
import { Icon } from "./Icon";

function releaseDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : ` (vydáno ${d.toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric" })})`;
}

/**
 * Nastavení → Aplikace: verze v tabletu, na serveru (NAS) a poslední vydání na GitHubu,
 * ruční kontrola a obnovení stránky na nasazenou verzi.
 */
export function SettingsApp() {
  // undefined = ještě nezjišťováno, null = nepodařilo se zjistit
  const [server, setServer] = useState<string | null | undefined>(undefined);
  const [release, setRelease] = useState<ReleaseInfo | null | undefined>(undefined);
  const [checking, setChecking] = useState(false);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);

  // verze na serveru je lokální a levná → zjistit hned po otevření
  useEffect(() => {
    let alive = true;
    void fetchServerVersion().then((v) => alive && setServer(v));
    return () => {
      alive = false;
    };
  }, []);

  const check = async () => {
    setChecking(true);
    const [s, r] = await Promise.all([fetchServerVersion(), fetchLatestRelease()]);
    setServer(s);
    setRelease(r);
    setCheckedAt(new Date());
    setChecking(false);
  };

  const state = updateState(APP_VERSION, server ?? null, release?.version ?? null);
  const checked = release !== undefined;

  return (
    <div className="form-grid">
      <dl className="kv">
        <dt>Verze v tabletu</dt>
        <dd>
          <b>{APP_VERSION}</b>
        </dd>
        <dt>Verze na serveru</dt>
        <dd>{server === undefined ? "zjišťuji…" : (server ?? "nezjištěna (vývojový server nebo chybí version.txt)")}</dd>
        <dt>Nejnovější vydání</dt>
        <dd>
          {!checked
            ? "zatím nezjištěno"
            : release
              ? `${release.version}${releaseDate(release.date)}`
              : "nepodařilo se zjistit (GitHub nedostupný nebo tablet bez internetu)"}
        </dd>
        <dt>Automaticky</dt>
        <dd>tablet každých 10 minut zjišťuje verzi na serveru a po nasazení nové se sám obnoví</dd>
      </dl>

      {state.kind === "reload" && (
        <p className="notice update-notice">
          Na serveru je nasazená verze <b>{state.version}</b>, tablet ale běží na {APP_VERSION}. Tlačítkem <b>Aktualizovat</b> se stránka
          načte znovu v nové verzi.
        </p>
      )}
      {checked && state.kind === "release" && (
        <p className="notice update-notice">
          Vyšla nová verze <b>{state.version}</b>. Stáhne ji NAS při příští automatické aktualizaci (Plánovač úloh DSM, skript
          aktualizace.sh) a tablet se pak obnoví sám. Hned: v DSM otevřete Ovládací panel → Plánovač úloh, vyberte úlohu aktualizace a
          klepněte na Spustit. Pak zde klepněte na Zkontrolovat aktualizace a Aktualizovat.
        </p>
      )}
      {checked && state.kind === "current" && (
        <p className="hint update-ok">
          <Icon name="check" size={18} /> Používáte nejnovější verzi.
        </p>
      )}

      {release && release.notes && (
        <section className="form-section">
          <h2 className="form-section-title">Co je nového ve verzi {release.version}</h2>
          <pre className="release-notes">{release.notes}</pre>
        </section>
      )}

      <div className="btn-row">
        <button className="btn-pill" type="button" disabled={checking} onClick={check}>
          <Icon name="refresh" size={18} /> {checking ? "Kontroluji…" : "Zkontrolovat aktualizace"}
        </button>
        {state.kind === "reload" && (
          <button className="btn-pill btn-pill--primary" type="button" onClick={() => location.reload()}>
            <Icon name="download" size={18} /> Aktualizovat na {state.version}
          </button>
        )}
        {checkedAt && <span className="hint">Zkontrolováno v {formatClock(checkedAt)}</span>}
      </div>
    </div>
  );
}

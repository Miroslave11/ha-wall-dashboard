import { useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { getStoredHassUrl } from "../config/connection";
import type { UserSettings } from "../config/types";
import { parseSettingsFile, serializeSettingsFile, settingsFileName } from "../config/settingsFile";
import { extractUserSettings, sameSettings } from "../config/userSettings";
import { APP_VERSION } from "../utils/appVersion";
import { useHass } from "../ha/HassContext";
import { EMPTY_REGISTRY, type HaRegistry } from "../utils/registry";
import { ConnectForm } from "./ConnectForm";
import { Icon } from "./Icon";
import { SettingsApp } from "./SettingsApp";
import { SettingsAlerts } from "./SettingsAlerts";
import { SettingsOther } from "./SettingsOther";
import { SettingsPhotoFrame } from "./SettingsPhotoFrame";
import { SettingsRooms } from "./SettingsRooms";
import { SettingsWebcams } from "./SettingsWebcams";

const STATUS: Record<string, string> = {
  connecting: "Připojuji…",
  connected: "Připojeno",
  reconnecting: "Obnovuji spojení…",
  error: "Chyba připojení",
};

type Tab = "connection" | "rooms" | "other" | "alerts" | "webcams" | "photoframe" | "app";
const TABS: Array<{ id: Tab; label: string }> = [
  { id: "connection", label: "Připojení" },
  { id: "rooms", label: "Místnosti" },
  { id: "other", label: "Ostatní entity" },
  { id: "alerts", label: "Upozornění" },
  { id: "webcams", label: "Webkamery" },
  { id: "photoframe", label: "Fotorámeček" },
  { id: "app", label: "Aplikace" },
];

/** Záložky bez vlastního uložení (nezobrazují lištu Uložit / Zahodit). */
const NO_SAVE: Tab[] = ["connection", "app"];

/** Sekce jen pro nástěnný dashboard (v mobilní aplikaci se nenabízejí). */
const WALL_ONLY: Tab[] = ["webcams", "photoframe", "app"];

/** Stav Nastavení pro aplikaci: neuložené změny a jejich uložení (varování při odchodu z Nastavení). */
export interface SettingsGuard {
  dirty: boolean;
  /** Uloží rozpracované změny; false = chyba (zůstane se v Nastavení, chyby jsou vidět). */
  save: () => Promise<boolean>;
}

export function SettingsPage({
  onPhotoFrame,
  guard,
  mobile = false,
  extra,
}: {
  /** Spuštění fotorámečku (jen nástěnný dashboard). */
  onPhotoFrame?: () => void;
  guard?: MutableRefObject<SettingsGuard | null>;
  /** Mobilní aplikace: bez sekcí, které se týkají jen dashboardu na zdi. */
  mobile?: boolean;
  /** Další část záložky Připojení (aktualizace aplikace v telefonu). */
  extra?: ReactNode;
}) {
  const { client, config, fileConfig, userSettings, saveUserSettings } = useHass();
  const [tab, setTab] = useState<Tab>(client?.isDemo ? "connection" : "rooms");
  const saved = useMemo(() => extractUserSettings(config), [config]);
  const [draft, setDraft] = useState<UserSettings>(saved);
  const [registry, setRegistry] = useState<HaRegistry>(EMPTY_REGISTRY);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const dirty = !sameSettings(draft, saved);

  useEffect(() => {
    let alive = true;
    client?.fetchRegistry().then((r) => alive && setRegistry(r));
    return () => {
      alive = false;
    };
  }, [client]);

  /** Úprava konceptu: kopie + změna (formuláře mění vnořená pole). */
  const update = (fn: (d: UserSettings) => void) => {
    setDraft((d) => {
      const next = structuredClone(d);
      fn(next);
      return next;
    });
    setNotice(null);
  };

  const onSave = async (): Promise<boolean> => {
    setBusy(true);
    const errs = await saveUserSettings(draft);
    setBusy(false);
    setErrors(errs);
    if (!errs.length) setNotice(client?.isDemo ? "Uloženo (v demu do tohoto prohlížeče)." : "Uloženo do Home Assistantu.");
    return !errs.length;
  };

  // aplikace se před odchodem z Nastavení zeptá, co s neuloženými změnami
  useEffect(() => {
    if (!guard) return;
    guard.current = { dirty, save: onSave };
  });
  useEffect(() => {
    if (!guard) return;
    return () => {
      guard.current = null;
    };
  }, [guard]);

  const onReset = async () => {
    setBusy(true);
    const errs = await saveUserSettings(null);
    setBusy(false);
    setErrors(errs);
    if (!errs.length) {
      setDraft(extractUserSettings(fileConfig));
      setNotice("Nastavení z aplikace smazáno, platí konfigurace ze souboru.");
    }
  };

  /** Nahrání zálohy ze souboru: rovnou uloží (stejná kontrola jako tlačítko Uložit). */
  const onImport = async (s: UserSettings): Promise<boolean> => {
    setBusy(true);
    const errs = await saveUserSettings(s);
    setBusy(false);
    setErrors(errs);
    if (errs.length) return false;
    setDraft(s);
    setNotice(client?.isDemo ? "Záloha nahrána (v demu do tohoto prohlížeče)." : "Záloha nahrána a uložena do Home Assistantu.");
    return true;
  };

  return (
    <section className="page glass settings" aria-label="Nastavení">
      <nav className="settings-nav" aria-label="Sekce nastavení">
        <h1 className="card-title">Nastavení</h1>
        <div className="settings-menu" role="tablist" aria-orientation="vertical">
          {TABS.filter((t) => !mobile || !WALL_ONLY.includes(t.id)).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`settings-menu-item${tab === t.id ? " settings-menu-item--active" : ""}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </nav>

      <div className="settings-main">
      <div className="settings-body">
        {tab === "connection" && (
          <ConnectionTab
            onPhotoFrame={onPhotoFrame}
            mobile={mobile}
            extra={extra}
            onReset={userSettings ? onReset : undefined}
            onImport={onImport}
            saved={saved}
            busy={busy}
          />
        )}
        {tab === "rooms" && <SettingsRooms draft={draft} update={update} registry={registry} />}
        {tab === "other" && <SettingsOther draft={draft} update={update} registry={registry} />}
        {tab === "alerts" && <SettingsAlerts draft={draft} update={update} registry={registry} />}
        {tab === "webcams" && <SettingsWebcams draft={draft} update={update} />}
        {tab === "photoframe" && <SettingsPhotoFrame draft={draft} update={update} />}
        {tab === "app" && <SettingsApp />}
      </div>

      {(!NO_SAVE.includes(tab) || errors.length > 0 || notice) && (
        <div className="save-bar">
          <div className="save-msg" aria-live="polite">
            {errors.length > 0 ? (
              <ul className="form-error">
                {errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            ) : dirty ? (
              <span className="save-dirty">Neuložené změny</span>
            ) : (
              <span className="hint">
                {notice ??
                  (!userSettings
                    ? "Používá se konfigurace ze souboru."
                    : client?.isDemo
                      ? "Nastavení je uložené v aplikaci (demo – v tomto prohlížeči)."
                      : "Nastavení je uložené v Home Assistantu.")}
              </span>
            )}
          </div>
          {!NO_SAVE.includes(tab) && (
            <div className="btn-row">
              <button
                type="button"
                className="btn-pill"
                disabled={!dirty || busy}
                onClick={() => {
                  setDraft(saved);
                  setErrors([]);
                }}
              >
                Zahodit změny
              </button>
              <button type="button" className="btn-pill btn-pill--primary" disabled={!dirty || busy} onClick={onSave}>
                <Icon name="check" size={18} /> {busy ? "Ukládám…" : "Uložit"}
              </button>
            </div>
          )}
        </div>
      )}
      </div>
    </section>
  );
}

function ConnectionTab({
  onPhotoFrame,
  mobile,
  extra,
  onReset,
  onImport,
  saved,
  busy,
}: {
  onPhotoFrame?: () => void;
  mobile: boolean;
  extra?: ReactNode;
  onReset?: () => void;
  onImport: (s: UserSettings) => Promise<boolean>;
  saved: UserSettings;
  busy: boolean;
}) {
  const { client, status, entities, config, userSettings, userSettingsWarning } = useHass();
  const storedUrl = getStoredHassUrl();

  return (
    <div className="form-grid">
      {client?.isDemo && (
        <p className="notice">
          Běží <strong>demo</strong> se simulovanými entitami. Zadejte adresu svého Home Assistantu a přihlaste se – pak v záložce
          Místnosti vyberete skutečné entity.
        </p>
      )}
      {userSettingsWarning && <p className="form-error">{userSettingsWarning}</p>}

      <dl className="kv">
        <dt>Režim</dt>
        <dd>{client?.isDemo ? "Demo (simulované entity)" : "Home Assistant"}</dd>
        <dt>Home Assistant</dt>
        <dd>
          {config.hass.url || "–"}
          {storedUrl ? " (zadáno v aplikaci)" : config.hass.url ? " (ze souboru)" : ""}
        </dd>
        <dt>Stav spojení</dt>
        <dd>{STATUS[status] ?? status}</dd>
        <dt>Počet entit</dt>
        <dd>{Object.keys(entities).length}</dd>
        <dt>Nastavení entit</dt>
        <dd>{userSettings ? (client?.isDemo ? "uložené v aplikaci (demo – v prohlížeči)" : "uložené v Home Assistantu") : "ze souboru config.json"}</dd>
        {mobile ? (
          <>
            <dt>Verze aplikace</dt>
            <dd>{APP_VERSION}</dd>
          </>
        ) : (
          <>
            <dt>Fotorámeček</dt>
            <dd>
              {config.photoFrame.enabled ? `po ${config.photoFrame.idleSeconds} s nečinnosti, fotka ${config.photoFrame.slideSeconds} s` : "vypnut"}
            </dd>
            <dt>Rozlišení displeje</dt>
            <dd>
              {window.innerWidth} × {window.innerHeight} (návrh {config.stage.width} × {config.stage.height})
            </dd>
          </>
        )}
      </dl>

      {mobile && <p className="hint">Místnosti, entity a upozornění jsou společné s dashboardem na zdi (stejný uživatel HA): změna se projeví na obou.</p>}

      {extra}

      <section className="form-section">
        <h2 className="form-section-title">Připojení k Home Assistantu</h2>
        <ConnectForm currentUrl={config.hass.url} />
      </section>

      <div className="btn-row">
        <button className="btn-pill" type="button" onClick={() => location.reload()}>
          <Icon name="refresh" size={18} /> Načíst znovu
        </button>
        {onPhotoFrame && (
          <button className="btn-pill" type="button" onClick={onPhotoFrame}>
            <Icon name="image" size={18} /> Spustit fotorámeček
          </button>
        )}
        {!client?.isDemo && (
          <button
            className="btn-pill"
            type="button"
            onClick={async () => {
              await client?.logout();
              location.reload();
            }}
          >
            <Icon name="logout" size={18} /> {mobile ? "Odhlásit telefon" : "Odhlásit tablet"}
          </button>
        )}
      </div>

      <SettingsBackup onReset={onReset} onImport={onImport} saved={saved} busy={busy} />
    </div>
  );
}

type Pending = { kind: "reset" } | { kind: "import"; settings: UserSettings; exported: string | null; file: string };

/** Záloha nastavení do souboru, nahrání ze zálohy a smazání nastavení z aplikace (obojí s potvrzením). */
function SettingsBackup({
  onReset,
  onImport,
  saved,
  busy,
}: {
  onReset?: () => void;
  onImport: (s: UserSettings) => Promise<boolean>;
  saved: UserSettings;
  busy: boolean;
}) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const download = () => {
    const now = new Date();
    const blob = new Blob([serializeSettingsFile(saved, APP_VERSION, now)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = settingsFileName(now);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const pick = async (file: File | undefined) => {
    if (input.current) input.current.value = ""; // stejný soubor půjde vybrat znovu
    if (!file) return;
    const parsed = parseSettingsFile(await file.text());
    if (!parsed.ok) {
      setFileError(parsed.error);
      setPending(null);
      return;
    }
    setFileError(null);
    setPending({ kind: "import", settings: parsed.settings, exported: parsed.exported, file: file.name });
  };

  const confirm = async () => {
    if (!pending) return;
    if (pending.kind === "reset") {
      setPending(null);
      onReset?.();
    } else if (await onImport(pending.settings)) {
      setPending(null);
    }
  };

  const exportedText = (iso: string | null) => {
    const d = iso ? new Date(iso) : null;
    return d && !Number.isNaN(d.getTime())
      ? ` ze dne ${d.toLocaleDateString("cs-CZ")} ${d.toLocaleTimeString("cs-CZ", { hour: "2-digit", minute: "2-digit" })}`
      : "";
  };

  return (
    <section className="form-section">
      <h2 className="form-section-title">Záloha nastavení</h2>
      <p className="hint">
        Místnosti, entity, upozornění, webkamery, zahrádka a fotorámeček z tohoto Nastavení. Záloha se stáhne jako soubor
        JSON; nahráním se obnoví (např. na novém tabletu nebo pod jiným uživatelem HA).
      </p>
      <div className="btn-row">
        <button className="btn-pill" type="button" onClick={download}>
          <Icon name="download" size={18} /> Stáhnout zálohu
        </button>
        <button className="btn-pill" type="button" disabled={busy} onClick={() => input.current?.click()}>
          <Icon name="upload" size={18} /> Nahrát ze zálohy
        </button>
        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          hidden
          aria-label="Soubor se zálohou nastavení"
          onChange={(e) => void pick(e.target.files?.[0])}
        />
        {onReset && (
          <button
            className="btn-pill"
            type="button"
            disabled={busy}
            onClick={() => {
              setFileError(null);
              setPending({ kind: "reset" });
            }}
          >
            <Icon name="trash" size={18} /> Smazat nastavení z aplikace
          </button>
        )}
      </div>
      {fileError && <p className="form-error">{fileError}</p>}

      {pending && (
        <div className="confirm-box" role="alertdialog" aria-labelledby="confirm-box-title">
          <p id="confirm-box-title" className="confirm-box-title">
            {pending.kind === "reset" ? "Opravdu smazat nastavení z aplikace?" : "Nahradit nastavení obsahem zálohy?"}
          </p>
          <p className="hint">
            {pending.kind === "reset"
              ? "Smažou se místnosti, entity a ostatní volby uložené v aplikaci a bude platit konfigurace ze souboru. Vrátit to půjde jen ze zálohy – nejdřív si ji můžete stáhnout."
              : `Soubor ${pending.file}${exportedText(pending.exported)}. Současné nastavení se přepíše; chcete-li ho mít, stáhněte si nejdřív zálohu.`}
          </p>
          <div className="btn-row">
            <button className="btn-pill" type="button" disabled={busy} onClick={() => setPending(null)}>
              Zrušit
            </button>
            <button
              className={`btn-pill ${pending.kind === "reset" ? "btn-pill--danger" : "btn-pill--primary"}`}
              type="button"
              disabled={busy}
              onClick={() => void confirm()}
            >
              <Icon name={pending.kind === "reset" ? "trash" : "check"} size={18} />{" "}
              {pending.kind === "reset" ? "Smazat" : busy ? "Nahrávám…" : "Nahrát a uložit"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

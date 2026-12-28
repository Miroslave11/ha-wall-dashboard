import type { AlertsConfig, UserSettings } from "../config/types";
import { ALERT_DEFAULTS } from "../utils/alerts";
import type { EntityFilter } from "../utils/entityOptions";
import type { HaRegistry } from "../utils/registry";
import { EntityField, EntityListField } from "./EntityPicker";
import { AddButton, RemoveButton } from "./SettingsOther";
import { SettingsWindowGuard } from "./SettingsWindowGuard";

const OPENINGS: EntityFilter = { domains: ["binary_sensor"], deviceClasses: ["window", "door", "opening", "garage_door", "moisture", "smoke", "gas"] };
const APPLIANCE: EntityFilter = { domains: ["sensor", "select", "binary_sensor"], deviceClasses: ["enum"] };
const DOOR: EntityFilter = { domains: ["binary_sensor", "sensor"], deviceClasses: ["door", "opening"] };
const BATTERY: EntityFilter = { domains: ["sensor", "binary_sensor"], deviceClasses: ["battery"] };
const DURATION: EntityFilter = { domains: ["sensor"], deviceClasses: ["duration"] };
const PERCENT: EntityFilter = { domains: ["sensor"] };
const PROBLEM: EntityFilter = { domains: ["binary_sensor", "sensor"], deviceClasses: ["problem", "safety", "enum"] };
const CONNECTIVITY: EntityFilter = { domains: ["binary_sensor"], deviceClasses: ["connectivity"] };
const WARNING: EntityFilter = { domains: ["binary_sensor", "sensor"], deviceClasses: ["safety"] };
const CALENDAR: EntityFilter = { domains: ["calendar"] };
const TODO: EntityFilter = { domains: ["todo"] };
const CRITICAL: EntityFilter = { domains: ["binary_sensor", "input_boolean"], deviceClasses: ["smoke", "gas", "carbon_monoxide", "moisture", "heat", "safety"] };
const REMINDER: EntityFilter = { domains: ["input_boolean", "binary_sensor", "switch"] };

interface Props {
  draft: UserSettings;
  update: (fn: (d: UserSettings) => void) => void;
  registry: HaRegistry;
}

/** Číslo, prázdné pole = výchozí hodnota (klíč se smaže). */
function OptNumber({ label, value, placeholder, hint, onChange }: { label: string; value?: number; placeholder: number; hint?: string; onChange: (v: number | undefined) => void }) {
  return (
    <label className="field field--narrow">
      <span className="field-label">{label}</span>
      <input
        className="input"
        type="number"
        inputMode="numeric"
        step={1}
        placeholder={String(placeholder)}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" || !Number.isFinite(Number(e.target.value)) ? undefined : Number(e.target.value))}
      />
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

/** Nastavení → Upozornění: co se hlásí v čipu Upozornění v horní liště. */
export function SettingsAlerts({ draft, update, registry }: Props) {
  const a: AlertsConfig = draft.alerts ?? {};
  /** Úprava `alerts` (vytvoří sekci, když chybí). */
  const edit = (fn: (al: AlertsConfig) => void) => update((d) => fn((d.alerts ??= {})));
  /** Nastaví nebo smaže (undefined / prázdné pole) jeden klíč. */
  const set = <K extends keyof AlertsConfig>(key: K, v: AlertsConfig[K]) =>
    edit((al) => {
      if (v === undefined || (Array.isArray(v) && v.length === 0)) delete al[key];
      else al[key] = v;
    });
  const nas = a.nas ?? {};
  const setNas = <K extends keyof NonNullable<AlertsConfig["nas"]>>(key: K, v: NonNullable<AlertsConfig["nas"]>[K]) =>
    edit((al) => {
      const n = (al.nas ??= {});
      if (v === undefined || (Array.isArray(v) && v.length === 0)) delete n[key];
      else n[key] = v;
      if (!Object.keys(n).length) delete al.nas;
    });

  return (
    <div className="form-grid">
      <p className="hint">
        Upozornění se ukazují v čipu Upozornění v horní liště (klepnutím se rozbalí seznam). Barva čipu odpovídá nejvážnějšímu: červená, oranžová, modrá
        (informace). Slabé baterie, nedostupná zařízení a topení se hlídají samy, ostatní zdroje se zapnou výběrem entit.
      </p>

      <section className="form-section">
        <h2 className="form-section-title">Vyskakovací okno na celou obrazovku</h2>
        <p className="hint">
          Nové upozornění (a kritický poplach) se ukáže na celou obrazovku. Okno nemá časovač: zavře se vždy až potvrzením (tlačítko Rozumím, u poplachu Potvrdit).
          V Nastavení a v noční černé obrazovce vyskočí jen kritický poplach, ostatní se ukážou po návratu.
        </p>
        <label className="field field--check">
          <input
            type="checkbox"
            checked={a.popup?.enabled !== false}
            onChange={(e) =>
              edit((al) => {
                const pp = (al.popup ??= {});
                if (e.target.checked) delete pp.enabled;
                else pp.enabled = false;
                if (!Object.keys(pp).length) delete al.popup;
              })
            }
          />
          <span>Ukazovat nová upozornění na celou obrazovku</span>
        </label>
        <label className="field field--narrow">
          <span className="field-label">Od jaké závažnosti</span>
          <select
            className="input"
            value={a.popup?.minSeverity ?? "warn"}
            disabled={a.popup?.enabled === false}
            onChange={(e) =>
              edit((al) => {
                const pp = (al.popup ??= {});
                const v = e.target.value as "danger" | "warn" | "info";
                if (v === "warn") delete pp.minSeverity;
                else pp.minSeverity = v;
                if (!Object.keys(pp).length) delete al.popup;
              })
            }
          >
            <option value="danger">Jen chyby</option>
            <option value="warn">Chyby a varování (výchozí)</option>
            <option value="info">Všechna upozornění</option>
          </select>
        </label>
        <EntityListField
          label="Kritické poplachy (kouř, plyn, únik vody nebo pomocník; stav „zapnuto“ = poplach, vyskočí i v noci, potvrzení pomocníka vypne)"
          filter={CRITICAL}
          registry={registry}
          values={a.critical ?? []}
          onChange={(v) => set("critical", v)}
        />
      </section>

      <SettingsWindowGuard />

      <section className="form-section">
        <h2 className="form-section-title">Okna a dveře</h2>
        <EntityListField
          label="Otevřená okna a dveře (stav „zapnuto“ = otevřeno, ukáže se i doba)"
          filter={OPENINGS}
          registry={registry}
          values={draft.header.alerts ?? []}
          onChange={(v) => update((d) => void (v.length ? (d.header.alerts = v) : delete d.header.alerts))}
        />
      </section>

      <section className="form-section">
        <h2 className="form-section-title">Spotřebiče</h2>
        <p className="hint">Myčka, pračka…: dokončený program, chyba a dvířka otevřená déle než 5 minut. Stav programu, např. Provozní stav z Home Connect.</p>
        {(a.appliances ?? []).map((ap, i) => (
          <div key={i} className="form-row form-row--item">
            <label className="field field--narrow">
              <span className="field-label">Název</span>
              <input className="input" type="text" value={ap.name} onChange={(e) => edit((al) => void (al.appliances![i].name = e.target.value))} />
            </label>
            <EntityField label="Stav programu" filter={APPLIANCE} registry={registry} value={ap.entity || undefined} onChange={(v) => edit((al) => void (al.appliances![i].entity = v ?? ""))} />
            <EntityField
              label="Dvířka (nepovinné)"
              filter={DOOR}
              registry={registry}
              value={ap.door}
              onChange={(v) => edit((al) => void (v ? (al.appliances![i].door = v) : delete al.appliances![i].door))}
            />
            <RemoveButton
              label={`Odebrat spotřebič ${ap.name}`}
              onClick={() =>
                edit((al) => {
                  al.appliances!.splice(i, 1);
                  if (!al.appliances!.length) delete al.appliances;
                })
              }
            />
          </div>
        ))}
        <AddButton label="Přidat spotřebič" onClick={() => edit((al) => void (al.appliances ??= []).push({ name: "Myčka", entity: "" }))} />
      </section>

      <section className="form-section">
        <h2 className="form-section-title">Baterie a nedostupná zařízení</h2>
        <div className="form-row">
          <OptNumber
            label="Slabá baterie pod (%)"
            value={a.batteryThreshold}
            placeholder={ALERT_DEFAULTS.batteryThreshold}
            onChange={(v) => set("batteryThreshold", v)}
          />
          <OptNumber
            label="Nedostupné déle než (min)"
            value={a.unavailableMinutes}
            placeholder={ALERT_DEFAULTS.unavailableMinutes}
            hint="0 = nehlásit"
            onChange={(v) => set("unavailableMinutes", v)}
          />
        </div>
        <p className="hint">Baterie se berou ze všech senzorů baterie v HA. Nedostupná zařízení jen z těch, která dashboard používá.</p>
        <EntityListField label="Baterie, které nehlásit (např. telefony)" filter={BATTERY} registry={registry} values={a.batteryExclude ?? []} onChange={(v) => set("batteryExclude", v)} />
      </section>

      <section className="form-section">
        <h2 className="form-section-title">Vysavač</h2>
        <p className="hint">Chyba vysavače se hlásí sama. Spotřební díly: senzory zbývajícího času filtru, kartáčů a senzorů.</p>
        <EntityListField label="Spotřební díly" filter={DURATION} registry={registry} values={a.vacuumConsumables ?? []} onChange={(v) => set("vacuumConsumables", v)} />
        <div className="form-row">
          <OptNumber label="Hlásit, když zbývá méně než (h)" value={a.consumableHours} placeholder={ALERT_DEFAULTS.consumableHours} onChange={(v) => set("consumableHours", v)} />
        </div>
      </section>

      <section className="form-section">
        <h2 className="form-section-title">NAS a internet</h2>
        <EntityListField label="Obsazení svazků (%)" filter={PERCENT} registry={registry} values={nas.volumes ?? []} onChange={(v) => setNas("volumes", v)} />
        <div className="form-row">
          <OptNumber label="Hlásit od obsazení (%)" value={nas.volumeThreshold} placeholder={ALERT_DEFAULTS.volumeThreshold} onChange={(v) => setNas("volumeThreshold", v)} />
        </div>
        <EntityListField
          label="Stav NAS (stav svazku, životnost disku, zabezpečení)"
          filter={PROBLEM}
          registry={registry}
          values={nas.problems ?? []}
          onChange={(v) => setNas("problems", v)}
        />
        <EntityField label="Připojení k internetu (např. stav WAN routeru)" filter={CONNECTIVITY} registry={registry} value={a.internet} onChange={(v) => set("internet", v)} />
      </section>

      <section className="form-section">
        <h2 className="form-section-title">Počasí</h2>
        <label className="field field--check">
          <input type="checkbox" checked={a.forecast !== false} onChange={(e) => set("forecast", e.target.checked ? undefined : false)} />
          <span>Z hodinové předpovědi: déšť do 3 hodin, silný vítr do 12 hodin, mráz do 18 hodin</span>
        </label>
        <div className="form-row">
          <OptNumber label="Mráz od (°C)" value={a.frostBelow} placeholder={ALERT_DEFAULTS.frostBelow} onChange={(v) => set("frostBelow", v)} />
          <OptNumber label="Silný vítr od (km/h)" value={a.windKmh} placeholder={ALERT_DEFAULTS.windKmh} onChange={(v) => set("windKmh", v)} />
        </div>
        <EntityField label="Výstrahy (např. Meteoalarm, nepovinné)" filter={WARNING} registry={registry} value={a.weatherWarning} onChange={(v) => set("weatherWarning", v)} />
      </section>

      <section className="form-section">
        <h2 className="form-section-title">Připomínky</h2>
        <EntityListField label="Kalendáře (události dnes a zítra, např. svoz odpadu)" filter={CALENDAR} registry={registry} values={a.calendars ?? []} onChange={(v) => set("calendars", v)} />
        <EntityListField label="Seznamy úkolů (počet nesplněných položek)" filter={TODO} registry={registry} values={a.todos ?? []} onChange={(v) => set("todos", v)} />
        <p className="hint">Vlastní připomínka: entita ve stavu „zapnuto“ (např. pomocník input_boolean, který zapne automatizace) s vlastním textem.</p>
        {(a.reminders ?? []).map((r, i) => (
          <div key={i} className="form-row form-row--item">
            <EntityField label="Entita" filter={REMINDER} registry={registry} value={r.entity || undefined} onChange={(v) => edit((al) => void (al.reminders![i].entity = v ?? ""))} />
            <label className="field">
              <span className="field-label">Text</span>
              <input className="input" type="text" value={r.text ?? ""} placeholder="název entity" onChange={(e) => edit((al) => void (al.reminders![i].text = e.target.value))} />
            </label>
            <RemoveButton
              label="Odebrat připomínku"
              onClick={() =>
                edit((al) => {
                  al.reminders!.splice(i, 1);
                  if (!al.reminders!.length) delete al.reminders;
                })
              }
            />
          </div>
        ))}
        <AddButton label="Přidat připomínku" onClick={() => edit((al) => void (al.reminders ??= []).push({ entity: "" }))} />
      </section>
    </div>
  );
}

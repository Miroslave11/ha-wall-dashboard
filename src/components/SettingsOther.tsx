import type { UserSettings } from "../config/types";
import { useHass } from "../ha/HassContext";
import type { EntityFilter } from "../utils/entityOptions";
import type { HaRegistry } from "../utils/registry";
import { newZoneId } from "../utils/garden";
import { parseVacuumRooms, suggestVacuumSensors } from "../utils/vacuumMap";
import { EntityField } from "./EntityPicker";
import { Icon } from "./Icon";

const WEATHER: EntityFilter = { domains: ["weather"] };
const TEMP: EntityFilter = { domains: ["sensor"], deviceClasses: ["temperature"] };
const VACUUM: EntityFilter = { domains: ["vacuum"] };
const COVER: EntityFilter = { domains: ["cover"] };
const SENSOR: EntityFilter = { domains: ["sensor"] };
const IMAGE: EntityFilter = { domains: ["image"] };
const SCENE: EntityFilter = { domains: ["scene", "script"] };
const SUN: EntityFilter = { domains: ["sun"] };
const SWITCH: EntityFilter = { domains: ["switch", "input_boolean"] };
const TRIGGER: EntityFilter = { domains: ["switch", "input_boolean", "button", "input_button", "script"] };
const MEDIA: EntityFilter = { domains: ["media_player"] };

interface Props {
  draft: UserSettings;
  update: (fn: (d: UserSettings) => void) => void;
  registry: HaRegistry;
}

/** Nastavení → Ostatní: entity mimo místnosti. */
export function SettingsOther({ draft, update, registry }: Props) {
  return (
    <div className="form-grid">
      <section className="form-section">
        <h2 className="form-section-title">Počasí</h2>
        <EntityField
          label="Předpověď počasí"
          filter={WEATHER}
          registry={registry}
          value={draft.weather?.entity}
          onChange={(v) => update((d) => void (d.weather = v ? { ...d.weather, entity: v } : undefined))}
        />
      </section>

      <section className="form-section">
        <h2 className="form-section-title">Grafy teplot</h2>
        <p className="hint">Na hlavní stránce se zobrazí první dva.</p>
        {draft.temperatures.map((t, i) => (
          <div key={i} className="form-row form-row--item">
            <label className="field">
              <span className="field-label">Název</span>
              <input className="input" type="text" value={t.name} onChange={(e) => update((d) => void (d.temperatures[i].name = e.target.value))} />
            </label>
            <EntityField
              label="Teploměr"
              filter={TEMP}
              registry={registry}
              value={t.entity || undefined}
              onChange={(v) => update((d) => void (d.temperatures[i].entity = v ?? ""))}
            />
            <label className="field field--narrow">
              <span className="field-label">Barva</span>
              <select
                className="input"
                value={t.color ?? "warm"}
                onChange={(e) => update((d) => void (d.temperatures[i].color = e.target.value as "warm" | "accent"))}
              >
                <option value="warm">teplá (uvnitř)</option>
                <option value="accent">modrá (venku)</option>
              </select>
            </label>
            <RemoveButton label={`Odebrat graf ${t.name}`} onClick={() => update((d) => void d.temperatures.splice(i, 1))} />
          </div>
        ))}
        <AddButton label="Přidat graf" onClick={() => update((d) => void d.temperatures.push({ name: "Teplota", entity: "", color: "warm" }))} />
      </section>

      <section className="form-section">
        <h2 className="form-section-title">Vysavač a žaluzie</h2>
        <div className="form-row">
          <EntityField
            label="Robotický vysavač"
            filter={VACUUM}
            registry={registry}
            value={draft.vacuum?.entity}
            onChange={(v) => update((d) => void (d.vacuum = v ? { ...d.vacuum, entity: v } : undefined))}
          />
          <EntityField
            label="Žaluzie"
            filter={COVER}
            registry={registry}
            value={draft.blinds?.entity}
            onChange={(v) => update((d) => void (d.blinds = v ? { ...d.blinds, entity: v } : undefined))}
          />
        </div>
        {draft.vacuum && <VacuumMapSettings draft={draft} update={update} registry={registry} />}
      </section>

      <MediaSettings draft={draft} update={update} registry={registry} />

      <GardenSettings draft={draft} update={update} registry={registry} />

      <section className="form-section">
        <h2 className="form-section-title">Scény</h2>
        <p className="hint">Tlačítka pod půdorysem. Funguje scéna (scene.*) i skript (script.*).</p>
        {draft.scenes.map((s, i) => (
          <div key={i} className="form-row form-row--item">
            <label className="field">
              <span className="field-label">Název tlačítka</span>
              <input className="input" type="text" value={s.name} onChange={(e) => update((d) => void (d.scenes[i].name = e.target.value))} />
            </label>
            <EntityField
              label="Scéna"
              filter={SCENE}
              registry={registry}
              value={s.entity}
              onChange={(v) =>
                update((d) => {
                  if (v) d.scenes[i].entity = v;
                  else delete d.scenes[i].entity;
                })
              }
            />
            <RemoveButton label={`Odebrat scénu ${s.name}`} onClick={() => update((d) => void d.scenes.splice(i, 1))} />
          </div>
        ))}
        <AddButton label="Přidat scénu" onClick={() => update((d) => void d.scenes.push({ name: "Nová scéna" }))} />
      </section>

      <section className="form-section">
        <h2 className="form-section-title">Horní lišta</h2>
        <EntityField
          label="Slunce (východ / západ)"
          filter={SUN}
          registry={registry}
          value={draft.header.sun}
          onChange={(v) => update((d) => void (v ? (d.header.sun = v) : delete d.header.sun))}
        />
        <p className="hint">Co se hlásí v čipu Upozornění, se nastavuje v záložce Upozornění.</p>
      </section>
    </div>
  );
}

/** Nastavení → Ostatní → Televize a hudba: přehrávač (Spotify na televizi) a oblíbené playlisty. */
function MediaSettings({ draft, update, registry }: Props) {
  const m = draft.media ?? undefined;
  const edit = (fn: (m: NonNullable<UserSettings["media"]>) => void) =>
    update((d) => {
      if (d.media) fn(d.media);
    });
  return (
    <section className="form-section">
      <h2 className="form-section-title">Televize a hudba</h2>
      <p className="hint">
        Karta Právě hraje (jen když něco hraje) a přehrávač po dlouhém stisku na ikonu televize. Pro ovládání se hodí přehrávač z
        integrace Google Cast, pro playlisty přehrávač z Music Assistantu (se Spotify jako zdrojem).
      </p>
      <div className="form-row">
        <EntityField
          label="Přehrávač (pauza, skladby, hlasitost)"
          filter={MEDIA}
          registry={registry}
          value={m?.entity}
          onChange={(v) => update((d) => void (d.media = v ? { ...d.media, entity: v } : null))}
        />
        {m && (
          <EntityField
            label="Music Assistant: playlisty, hledání a knihovna (nepovinné)"
            filter={MEDIA}
            registry={registry}
            value={m.playlistEntity}
            onChange={(v) => edit((x) => void (v ? (x.playlistEntity = v) : delete x.playlistEntity))}
          />
        )}
      </div>
      {m && (
        <>
          <h3 className="form-subtitle">Oblíbené playlisty</h3>
          <p className="hint">Odkaz ze Spotify (Sdílet → Kopírovat odkaz na playlist) nebo název playlistu v Music Assistantu.</p>
          {(m.playlists ?? []).map((p, i) => (
            <div key={i} className="form-row form-row--item">
              <label className="field">
                <span className="field-label">Název tlačítka</span>
                <input className="input" type="text" value={p.name} onChange={(e) => edit((x) => void (x.playlists![i].name = e.target.value))} />
              </label>
              <label className="field">
                <span className="field-label">Odkaz nebo název playlistu</span>
                <input className="input" type="text" value={p.uri} placeholder="https://open.spotify.com/playlist/…" onChange={(e) => edit((x) => void (x.playlists![i].uri = e.target.value))} />
              </label>
              <RemoveButton label={`Odebrat playlist ${p.name}`} onClick={() => edit((x) => void x.playlists!.splice(i, 1))} />
            </div>
          ))}
          <AddButton label="Přidat playlist" onClick={() => edit((x) => void (x.playlists ??= []).push({ name: "Nový playlist", uri: "" }))} />
        </>
      )}
    </section>
  );
}

/** Nastavení → Ostatní → Zahrádka: zóny zalévání (truhlíky, záhony) a automatika. */
function GardenSettings({ draft, update, registry }: Props) {
  const g = draft.garden ?? { zones: [] };
  const edit = (fn: (g: NonNullable<UserSettings["garden"]>) => void) =>
    update((d) => {
      d.garden ??= { zones: [] };
      fn(d.garden);
    });
  return (
    <section className="form-section">
      <h2 className="form-section-title">Zahrádka</h2>
      <p className="hint">
        Stránka Zahrádka: nákres shora, klepnutím se zóna vybere a zalévání se zapne nebo vypne. Ventil zóny je spínač (switch / input_boolean):
        zapnuto = zalévá se. Truhlíky se kreslí v řadě v tomto pořadí, záhony za nimi.
      </p>
      {g.zones.map((z, i) => (
        <div key={z.id} className="form-row form-row--item">
          <label className="field">
            <span className="field-label">Název</span>
            <input className="input" type="text" value={z.name} onChange={(e) => edit((x) => void (x.zones[i].name = e.target.value))} />
          </label>
          <label className="field field--narrow">
            <span className="field-label">Druh</span>
            <select className="input" value={z.type ?? "box"} onChange={(e) => edit((x) => void (e.target.value === "bed" ? (x.zones[i].type = "bed") : delete x.zones[i].type))}>
              <option value="box">truhlík</option>
              <option value="bed">záhon</option>
            </select>
          </label>
          <EntityField label="Ventil (zalévání)" filter={SWITCH} registry={registry} value={z.entity || undefined} onChange={(v) => edit((x) => void (x.zones[i].entity = v ?? ""))} />
          <EntityField
            label="V automatice (nepovinné)"
            filter={SWITCH}
            registry={registry}
            value={z.auto}
            onChange={(v) => edit((x) => void (v ? (x.zones[i].auto = v) : delete x.zones[i].auto))}
          />
          <RemoveButton label={`Odebrat zónu ${z.name}`} onClick={() => edit((x) => void x.zones.splice(i, 1))} />
        </div>
      ))}
      <AddButton
        label="Přidat truhlík nebo záhon"
        onClick={() => edit((x) => void x.zones.push({ id: newZoneId(x.zones.map((z) => z.id)), name: `Truhlík ${x.zones.length + 1}`, entity: "" }))}
      />
      <div className="form-row">
        <EntityField label="Automatické zalévání (hlavní vypínač)" filter={SWITCH} registry={registry} value={g.auto} onChange={(v) => edit((x) => void (v ? (x.auto = v) : delete x.auto))} />
        <EntityField
          label="Zalít vše postupně (spínač, tlačítko nebo skript)"
          filter={TRIGGER}
          registry={registry}
          value={g.sequence}
          onChange={(v) => edit((x) => void (v ? (x.sequence = v) : delete x.sequence))}
        />
      </div>
      <label className="field">
        <span className="field-label">Stavba na konci řady (prázdné = nekreslit)</span>
        <input className="input" type="text" value={g.shed ?? "Budka"} onChange={(e) => edit((x) => void (x.shed = e.target.value))} />
      </label>
    </section>
  );
}

type VacuumSensorKey = "positionEntity" | "roomsEntity" | "roomEntity" | "mapEntity";

/**
 * Skutečná poloha vysavače v půdorysu: senzory z Xiaomi Cloud Map Extractoru v3 a spárování
 * čísel místností vysavače s místnostmi dashboardu.
 */
function VacuumMapSettings({ draft, update, registry }: Props) {
  const { entities } = useHass();
  const vac = draft.vacuum!;
  const vacRooms = parseVacuumRooms(vac.roomsEntity ? entities[vac.roomsEntity] : undefined);
  const nums = Object.keys(vacRooms).sort((a, b) => Number(a) - Number(b));

  // smazání = prázdná hodnota (ne odebrání klíče), aby se volba nevrátila z config souboru (viz mergeVacuum)
  const setSensor = (key: VacuumSensorKey, v: string | undefined) => update((d) => void (d.vacuum && (d.vacuum[key] = v ?? "")));
  const findSensors = () => {
    const s = suggestVacuumSensors(entities);
    update((d) => void (d.vacuum && Object.assign(d.vacuum, s)));
  };
  const setRoom = (num: string, roomId: string) =>
    update((d) => {
      if (!d.vacuum) return;
      const map = { ...(d.vacuum.roomMap ?? {}) };
      if (roomId) map[num] = roomId;
      else delete map[num];
      d.vacuum.roomMap = map;
    });

  return (
    <>
      <h3 className="form-subtitle">Poloha vysavače v půdorysu</h3>
      <p className="hint">
        Senzory z integrace Xiaomi Cloud Map Extractor (v3). Bez nich se během úklidu ukazuje jen animace. Spárujte aspoň 3 místnosti, aby se poznalo otočení
        mapy vysavače.
      </p>
      <div className="form-row">
        <EntityField label="Poloha (…_vacuum_position)" filter={SENSOR} registry={registry} value={vac.positionEntity} onChange={(v) => setSensor("positionEntity", v)} />
        <EntityField label="Místnosti (…_rooms)" filter={SENSOR} registry={registry} value={vac.roomsEntity} onChange={(v) => setSensor("roomsEntity", v)} />
      </div>
      <div className="form-row">
        <EntityField label="Aktuální místnost (…_vacuum_room_id, nepovinné)" filter={SENSOR} registry={registry} value={vac.roomEntity} onChange={(v) => setSensor("roomEntity", v)} />
        <EntityField label="Obrázek mapy (image.…_live_map, nepovinné)" filter={IMAGE} registry={registry} value={vac.mapEntity} onChange={(v) => setSensor("mapEntity", v)} />
      </div>
      <button type="button" className="chip-add" onClick={findSensors}>
        <Icon name="vacuum" size={16} /> Najít senzory mapy
      </button>
      {vac.roomsEntity &&
        (nums.length === 0 ? (
          <p className="hint">Senzor místností zatím nemá žádné místnosti (mapa se ještě nestáhla?).</p>
        ) : (
          <div className="form-row form-row--wrap">
            {nums.map((n) => (
              <label key={n} className="field field--narrow">
                <span className="field-label">Místnost vysavače {n}</span>
                <select className="input" value={vac.roomMap?.[n] ?? ""} onChange={(e) => setRoom(n, e.target.value)}>
                  <option value="">– nespárováno –</option>
                  {draft.rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        ))}
    </>
  );
}

export function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="chip-add" onClick={onClick}>
      <Icon name="plus" size={16} /> {label}
    </button>
  );
}

export function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="icon-btn icon-btn--field" onClick={onClick} aria-label={label}>
      <Icon name="trash" size={18} />
    </button>
  );
}

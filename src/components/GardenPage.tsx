import type { CSSProperties } from "react";
import { useState } from "react";
import type { GardenZoneConfig } from "../config/types";
import { useConfig, useHass } from "../ha/HassContext";
import { setGardenZone, triggerEntity } from "../ha/actions";
import { useClock } from "../hooks/useClock";
import { formatSince } from "../utils/alerts";
import { defaultZone, gardenLayout, minutesInState, zoneLabel, zoneState, type GardenRect } from "../utils/garden";
import { Icon } from "./Icon";

/** Poloha obdélníku nákresu v procentech plochy (nákres se škáluje s kartou). */
function pos(r: GardenRect, w: number, h: number): CSSProperties {
  return { left: `${(r.x / w) * 100}%`, top: `${(r.y / h) * 100}%`, width: `${(r.w / w) * 100}%`, height: `${(r.h / h) * 100}%` };
}

const run = (p: Promise<unknown> | undefined) => p?.catch((err) => console.error("Ovládání zalévání selhalo", err));

/** Stránka Zahrádka: nákres truhlíků a záhonů shora, vpravo ovládání vybrané zóny a celé zahrádky. */
export function GardenPage() {
  const { garden } = useConfig();
  const { client, entities } = useHass();
  const now = useClock(30_000).getTime();
  const zones = garden?.zones ?? [];
  const [picked, setPicked] = useState<string | null>(null);

  if (!zones.length) {
    return (
      <section className="page glass" aria-label="Zahrádka">
        <h1 className="card-title">Zahrádka</h1>
        <p>Žádné zóny zalévání. Přidejte truhlíky a záhony v Nastavení → Ostatní → Zahrádka (nebo v configu v části „garden“).</p>
      </section>
    );
  }

  const selectedId = zones.some((z) => z.id === picked) ? picked : defaultZone(zones, entities);
  const selected = zones.find((z) => z.id === selectedId) ?? zones[0];
  const layout = gardenLayout(zones, garden?.shed !== "");
  const { width: W, height: H } = layout;
  const watering = zones.filter((z) => zoneState(entities[z.entity]) === "on");
  const autoOn = garden?.auto ? entities[garden.auto]?.state === "on" : undefined;

  return (
    <section className="page glass garden-page" aria-label="Zahrádka">
      <div className="garden-head">
        <h1 className="card-title">Zahrádka</h1>
        <span className={`garden-flag${watering.length ? " garden-flag--on" : ""}`}>
          <Icon name="drop" size={14} /> {watering.length ? `Zalévá: ${watering.map((z) => z.name).join(", ")}` : "Nic se nezalévá"}
        </span>
        {autoOn !== undefined && <span className="garden-flag">Automatika {autoOn ? "zapnutá" : "vypnutá"}</span>}
      </div>

      <div className="garden-body">
        <div className="garden-plan" aria-label="Nákres zahrádky shora">
          <span className="garden-caption">Pohled shora</span>
          <div className="garden-canvas" style={{ aspectRatio: `${W} / ${H}` }}>
            {layout.gravel && <span className="garden-gravel" aria-hidden="true" style={pos(layout.gravel, W, H)} />}
            {layout.zones.map(({ zone, ...r }) => (
              <ZoneTile key={zone.id} zone={zone} rect={r} W={W} H={H} now={now} selected={zone.id === selected.id} onPick={() => setPicked(zone.id)} />
            ))}
            {layout.shed && (
              <>
                <span className="garden-shed" aria-hidden="true" style={pos(layout.shed, W, H)} />
                <span className="garden-label garden-label--shed" style={{ ...pos(layout.shed, W, H), top: `${((layout.shed.y + layout.shed.h + 10) / H) * 100}%`, height: "auto" }}>
                  {garden?.shed || "Budka"}
                </span>
              </>
            )}
          </div>
          <p className="garden-hint">Klepnutím na truhlík nebo záhon ho vyberete, zalévání se ovládá vpravo.</p>
        </div>

        <aside className="garden-panel">
          <ZonePanel zone={selected} now={now} />
          {(garden?.auto || garden?.sequence) && (
            <div className="garden-all">
              <div className="garden-sub">Celá zahrádka</div>
              {garden.auto && (
                <SwitchRow
                  label="Automatické zalévání"
                  entity={garden.auto}
                  onToggle={(on) => client && run(setGardenZone(client, garden.auto!, on))}
                />
              )}
              {garden.sequence && <SequenceButton entity={garden.sequence} />}
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}

function ZoneTile({ zone, rect, W, H, now, selected, onPick }: { zone: GardenZoneConfig; rect: GardenRect; W: number; H: number; now: number; selected: boolean; onPick: () => void }) {
  const { entities } = useHass();
  const e = entities[zone.entity];
  const st = zoneState(e);
  const bed = zone.type === "bed";
  const label = zoneLabel(e, now);
  return (
    <>
      <button
        type="button"
        className={`garden-zone${bed ? " garden-zone--bed" : ""}${st === "on" ? " garden-zone--on" : ""}${st === "unavailable" ? " garden-zone--na" : ""}${selected ? " garden-zone--selected" : ""}`}
        style={pos(rect, W, H)}
        onClick={onPick}
        aria-pressed={selected}
        aria-label={`${zone.name}: ${label}`}
      >
        {!bed && <Plants seed={zone.id} />}
        {st === "on" && <span className="garden-drops" aria-hidden="true" />}
      </button>
      <span className={`garden-label${st === "on" ? " garden-label--on" : ""}`} style={{ ...pos(rect, W, H), top: `${((rect.y + rect.h + 10) / H) * 100}%`, height: "auto" }}>
        <b>{zone.name}</b>
        <small>{label}</small>
      </span>
    </>
  );
}

/** Rostliny v truhlíku (jen ozdoba): poloha odvozená z id, aby se nehýbaly při překreslení. */
function Plants({ seed }: { seed: string }) {
  const h = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return (
    <span className="garden-plants" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => {
        const r = (h >>> (i * 5)) & 31;
        return <span key={i} style={{ left: `${14 + ((i * 37 + r) % 66)}%`, top: `${16 + ((i * 53 + r) % 62)}%`, width: `${12 + (r % 8)}%` }} />;
      })}
    </span>
  );
}

function ZonePanel({ zone, now }: { zone: GardenZoneConfig; now: number }) {
  const { client, entities } = useHass();
  const e = entities[zone.entity];
  const st = zoneState(e);
  const min = minutesInState(e, now);
  return (
    <div className="garden-zone-panel">
      <div>
        <div className="garden-sub">Vybráno</div>
        <h2 className="garden-name">{zone.name}</h2>
      </div>
      <div className={`garden-status${st === "on" ? " garden-status--on" : ""}`}>
        {st === "on" && (
          <>
            <b>Zalévá se</b>
            <span className="garden-time">{min < 1 ? "právě začalo" : formatSince(min)}</span>
          </>
        )}
        {st === "off" && (
          <>
            <b>Nezalévá se</b>
            <span className="garden-sub">{e?.last_changed ? `vypnuto před ${formatSince(min)}` : ""}</span>
          </>
        )}
        {st === "unavailable" && (
          <>
            <b>Nedostupné</b>
            <span className="garden-sub">Ventil teď neodpovídá (zalévání může být mimo sezónu vypnuté).</span>
          </>
        )}
      </div>
      <button
        type="button"
        className={`btn-pill garden-main-btn${st === "on" ? " btn-pill--danger" : " btn-pill--primary"}`}
        disabled={st === "unavailable" || !client}
        onClick={() => client && run(setGardenZone(client, zone.entity, st !== "on"))}
      >
        <Icon name={st === "on" ? "close" : "drop"} size={18} />
        {st === "on" ? "Zastavit zalévání" : "Začít zalévat"}
      </button>
      {zone.auto && (
        <SwitchRow label="Zalévat automaticky" entity={zone.auto} onToggle={(on) => client && run(setGardenZone(client, zone.auto!, on))} />
      )}
    </div>
  );
}

/** Řádek s přepínačem napojeným na spínač v HA (automatika). */
function SwitchRow({ label, entity, onToggle }: { label: string; entity: string; onToggle: (on: boolean) => void }) {
  const { entities } = useHass();
  const e = entities[entity];
  const on = e?.state === "on";
  const na = !e || e.state === "unavailable" || e.state === "unknown";
  return (
    <button type="button" className="garden-switch" role="switch" aria-checked={on} disabled={na} onClick={() => onToggle(!on)}>
      <span>{label}</span>
      <span className={`garden-switch-track${on ? " garden-switch-track--on" : ""}`} aria-hidden="true">
        <span />
      </span>
    </button>
  );
}

function SequenceButton({ entity }: { entity: string }) {
  const { client, entities } = useHass();
  const e = entities[entity];
  const toggles = !/^(button|input_button|script|scene)\./.test(entity);
  const on = toggles && e?.state === "on";
  const na = !e || e.state === "unavailable";
  return (
    <button type="button" className={`btn-pill${on ? " btn-pill--danger" : ""}`} disabled={na || !client} onClick={() => client && run(triggerEntity(client, entity, e?.state))}>
      <Icon name="drop" size={18} />
      {on ? "Zastavit postupné zalévání" : "Zalít vše postupně"}
    </button>
  );
}

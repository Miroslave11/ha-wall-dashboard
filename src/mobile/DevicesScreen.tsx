import { DevicesCard } from "../components/DevicesCard";
import { Icon, type IconName } from "../components/Icon";
import { useConfig, useHass } from "../ha/HassContext";
import { applianceLabel, isOpen } from "./devices";
import type { MobileSheet } from "./nav";

/** Zařízení: vysavač, spotřebiče a stav oken a dveří. */
export function DevicesScreen({ onOpen }: { onOpen: (s: MobileSheet) => void }) {
  const cfg = useConfig();
  const { entities } = useHass();
  const appliances = cfg.alerts?.appliances ?? [];
  const openings = cfg.header.alerts ?? [];

  return (
    <>
      <DevicesCard onOpen={() => onOpen({ kind: "vacuum" })} />
      {appliances.length > 0 && (
        <section className="glass m-list" aria-label="Spotřebiče">
          <h2>Spotřebiče</h2>
          {appliances.map((a) => {
            const label = applianceLabel(entities[a.entity], a.doneStates);
            const door = a.door ? isOpen(entities[a.door]) : null;
            return <Row key={a.entity} icon="drop" name={a.name} state={door ? `${label} · dvířka otevřená` : label} active={label === "Běží"} />;
          })}
        </section>
      )}
      {openings.length > 0 && (
        <section className="glass m-list" aria-label="Okna a dveře">
          <h2>Okna a dveře</h2>
          {openings.map((id) => {
            const open = isOpen(entities[id]);
            return <Row key={id} icon="window" name={String(entities[id]?.attributes.friendly_name ?? id)} state={open === null ? "Nedostupné" : open ? "Otevřeno" : "Zavřeno"} warn={open === true} />;
          })}
        </section>
      )}
      {!cfg.vacuum && !appliances.length && !openings.length && <p className="m-empty">Žádná zařízení. Přidejte je v Nastavení → Ostatní entity a Upozornění.</p>}
    </>
  );
}

function Row({ icon, name, state, active, warn }: { icon: IconName; name: string; state: string; active?: boolean; warn?: boolean }) {
  return (
    <div className={`m-row${active ? " m-row--active" : ""}${warn ? " m-row--warn" : ""}`}>
      <Icon name={icon} size={20} />
      <span>{name}</span>
      <b>{state}</b>
    </div>
  );
}

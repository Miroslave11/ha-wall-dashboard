import { Icon } from "../components/Icon";
import { TempCard } from "../components/TempCard";
import { useConfig, useHass } from "../ha/HassContext";
import { allLightsOff } from "../ha/actions";
import { useHistory } from "../hooks/useHistory";
import { czPlural } from "../utils/format";
import { attachFileExtras } from "../utils/roomExtras";
import type { MobileSheet } from "./nav";
import { RoomCard } from "./RoomCard";

/** Domů: teploty a místnosti se světly. */
export function HomeScreen({ onOpen }: { onOpen: (s: MobileSheet) => void }) {
  const cfg = useConfig();
  const { client, entities } = useHass();
  // stromek a televize ze starší konfigurace (floorplan) se ukážou ve své místnosti
  const { rooms } = attachFileExtras(cfg.floorplan.rooms, cfg.floorplan);
  const lit = new Set(rooms.flatMap((r) => r.lights).filter((id) => entities[id]?.state === "on")).size;
  const sparks = useHistory(
    cfg.temperatures.map((t) => t.entity),
    cfg.historyHours,
  );

  return (
    <>
      {cfg.temperatures.length > 0 && (
        <div className="temps">
          {cfg.temperatures.map((t) => (
            <TempCard
              key={t.entity}
              card={t}
              history={sparks[t.entity]}
              hours={cfg.historyHours}
              onOpen={() => onOpen({ kind: "history", spec: { title: t.name, entity: t.entity, kind: "temperature", color: t.color } })}
            />
          ))}
        </div>
      )}
      <div className="m-lights-bar">
        <span>{lit ? `${lit} ${czPlural(lit, "světlo svítí", "světla svítí", "světel svítí")}` : "Nic nesvítí"}</span>
        {lit > 0 && (
          <button type="button" className="btn-pill" disabled={!client} onClick={() => client && allLightsOff(client, rooms).catch((e) => console.error("Zhasnutí selhalo", e))}>
            <Icon name="power" size={18} /> Zhasnout vše
          </button>
        )}
      </div>
      {rooms.map((r) => (
        <RoomCard key={r.id} room={r} onOpen={onOpen} />
      ))}
    </>
  );
}

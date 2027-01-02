import type { CSSProperties } from "react";
import type { RoomConfig } from "../config/types";
import { Icon, type IconName } from "../components/Icon";
import { RoomClimate } from "../components/RoomClimate";
import { useHass } from "../ha/HassContext";
import { lightBrightness, roomBrightness, toggleLight } from "../ha/actions";
import { formatNumber } from "../utils/format";
import { lightCaps, lightGlowRgb } from "../utils/lightColor";
import type { MobileSheet } from "./nav";

/** Místnost na telefonu: teplota, pohyb, topení a dlaždice světel (klepnutí přepne, ikona posuvníků otevře jas a barvu). */
export function RoomCard({ room, onOpen }: { room: RoomConfig; onOpen: (s: MobileSheet) => void }) {
  const { entities } = useHass();
  const b = roomBrightness(room, entities);
  const motion = room.motion ? entities[room.motion]?.state === "on" : false;

  const heater = room.heater ? entities[room.heater] : undefined;
  const heaterNa = !heater || heater.state === "unavailable" || heater.state === "unknown";
  const target = heater?.attributes.temperature;
  const heating = !heaterNa && heater.state !== "off" && heater.attributes.hvac_action === "heating";
  const heaterText = heaterNa ? "–" : heater.state === "off" ? "Vyp." : typeof target === "number" ? `${formatNumber(target)}°` : "";

  const nameOf = (id: string) => room.fixtures?.find((f) => f.entity === id)?.name ?? String(entities[id]?.attributes.friendly_name ?? id);

  return (
    <section className={`glass m-room${b > 0 ? " m-room--on" : ""}`} style={{ "--glow-op": b > 0 ? (0.3 + 0.7 * b).toFixed(2) : "0" } as CSSProperties} aria-label={room.name}>
      <div className="m-room-head">
        <h2>{room.name}</h2>
        {motion && <span className="motion-dot" role="img" aria-label="Pohyb" />}
        <RoomClimate room={room} onHistory={(spec) => onOpen({ kind: "history", spec })} />
        {room.heater && (
          <button
            type="button"
            className={`m-heat${heating ? " m-heat--on" : ""}`}
            onClick={() => onOpen({ kind: "heater", entity: room.heater!, name: room.name })}
            aria-label={`${room.name}: topení ${heaterText}${heating ? ", topí" : ""}, otevřít ovládání`}
          >
            <Icon name="flame" size={18} strokeWidth={1.8} /> {heaterText}
          </button>
        )}
      </div>
      <div className="m-tiles">
        {room.lights.map((id) => (
          <LightTile
            key={id}
            id={id}
            name={nameOf(id)}
            icon={room.fixtures?.find((f) => f.entity === id)?.type === "strip" ? "ledStrip" : "bulb"}
            onDetail={lightCaps(entities[id]).dimmable ? () => onOpen({ kind: "lights", roomId: room.id, focus: id }) : undefined}
          />
        ))}
        {room.projector && <LightTile id={room.projector.entity} name={room.projector.name ?? "Domácí kino"} icon="tv" />}
        {room.tree && <LightTile id={room.tree.entity} name={room.tree.name ?? "Vánoční stromek"} icon="tree" />}
      </div>
    </section>
  );
}

function LightTile({ id, name, icon, onDetail }: { id: string; name: string; icon: IconName; onDetail?: () => void }) {
  const { client, entities } = useHass();
  const e = entities[id];
  const na = !e || e.state === "unavailable" || e.state === "unknown";
  const b = lightBrightness(id, entities);
  const on = b > 0;
  const glow = lightGlowRgb(e);
  const state = na ? "Nedostupné" : !on ? "Vypnuto" : onDetail ? `${Math.round(b * 100)} %` : "Zapnuto";

  return (
    <div className={`m-tile${on ? " m-tile--on" : ""}${na ? " m-tile--na" : ""}`} style={glow ? ({ "--light-rgb": glow, "--light": `rgb(${glow})` } as CSSProperties) : undefined}>
      <button
        type="button"
        className="m-tile-main"
        disabled={na || !client}
        aria-pressed={on}
        aria-label={`${name}, ${state}`}
        onClick={() => client && toggleLight(client, id, entities).catch((err) => console.error("Přepnutí selhalo", err))}
      >
        <Icon name={icon} size={22} strokeWidth={1.7} />
        <span className="m-tile-text">
          <b>{name}</b>
          <small>{state}</small>
        </span>
      </button>
      {onDetail && (
        <button type="button" className="m-tile-more" onClick={onDetail} aria-label={`${name}: jas a barva`}>
          <Icon name="sliders" size={20} />
        </button>
      )}
    </div>
  );
}

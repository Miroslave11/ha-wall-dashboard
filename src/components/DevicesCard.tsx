import { useConfig, useEntity, useHass } from "../ha/HassContext";
import { mediaPlayPause, vacuumToggle } from "../ha/actions";
import { mediaInfo, mediaSubtitle } from "../utils/media";
import { VACUUM_STATES } from "../utils/vacuumRooms";
import { Icon } from "./Icon";
import { MediaCover, useMediaPlayer, usePending } from "./MediaModal";

/**
 * Karta zařízení: vysavač (klepnutí na název a stav otevře okno s místnostmi, `onOpen`)
 * a Právě hraje na televizi, jen když něco hraje nebo je pozastavené (klepnutí otevře přehrávač, `onMedia`).
 */
export function DevicesCard({ onOpen, onMedia }: { onOpen: () => void; onMedia: () => void }) {
  const { vacuum, media } = useConfig();
  if (!vacuum && !media) return null;

  return (
    <section className="devices glass" aria-label="Zařízení">
      {vacuum && <VacuumRow onOpen={onOpen} />}
      {media && <MediaRow onOpen={onMedia} />}
    </section>
  );
}

function VacuumRow({ onOpen }: { onOpen: () => void }) {
  const { client } = useHass();
  const { vacuum } = useConfig();
  const vac = useEntity(vacuum?.entity);
  if (!vacuum) return null;

  const busy = vac?.state === "cleaning" || vac?.state === "returning";
  const cleaning = vac?.state === "cleaning";
  const vacBattery = vac?.attributes.battery_level;
  const vacText = [VACUUM_STATES[vac?.state ?? ""] ?? vac?.state ?? "–", cleaning && vacuum?.area ? vacuum.area : null, !cleaning && typeof vacBattery === "number" ? `${vacBattery} %` : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="device-row">
      <button type="button" className="device-open" aria-label={`${vacuum.name ?? "Robotický vysavač"}: úklid místností`} onClick={onOpen}>
        <span className="icon-circle" style={{ color: cleaning ? "var(--accent)" : undefined }}>
          <Icon name="vacuum" />
        </span>
        <div className="device-body">
          <h2>{vacuum.name ?? "Robotický vysavač"}</h2>
          <div className="device-sub">
            <span className="dot" style={{ width: 7, height: 7, background: cleaning ? "var(--accent)" : "rgba(232,236,255,0.45)", boxShadow: cleaning ? "0 0 8px var(--accent)" : "none" }} />
            {vacText}
          </div>
        </div>
      </button>
      <button className={`btn-pill${busy ? " btn-pill--active" : ""}`} style={{ padding: "0 18px" }} onClick={() => client && vacuumToggle(client, vacuum.entity, vac?.state)}>
        {busy ? "Do doku" : "Uklidit"}
      </button>
    </div>
  );
}

/** Právě hraje: obal, skladba a interpret, tlačítko pauzy. Bez hrající skladby se neukazuje. */
function MediaRow({ onOpen }: { onOpen: () => void }) {
  const { client } = useHass();
  const { vacuum } = useConfig();
  const { entityId, entity } = useMediaPlayer();
  const m = mediaInfo(entity, client?.hassUrl ?? "");
  const [pending, markPending] = usePending(m.state);
  if (!entityId || !m.active) return null;

  return (
    <>
      {vacuum && <div className="divider" />}
      <div className="device-row">
        <button type="button" className="device-open" aria-label={`Právě hraje: ${m.title}${m.artist ? ` – ${m.artist}` : ""}, otevřít přehrávač`} onClick={onOpen}>
          <MediaCover picture={m.picture} size="sm" />
          <div className="device-body">
            <h2 className="media-row-title">{m.title}</h2>
            <div className="device-sub">
              {m.playing && <span className="media-eq" aria-hidden="true"><i /><i /><i /></span>}
              <span className="media-row-sub">{mediaSubtitle(m) || (m.playing ? "Hraje" : "Pozastaveno")}</span>
            </div>
          </div>
        </button>
        {m.can.playPause && (
          <button
            type="button"
            className={`icon-btn media-row-play${pending ? " media-btn--pending" : ""}`}
            aria-label={m.playing ? "Pozastavit" : "Přehrát"}
            onClick={() => {
              markPending();
              if (client) mediaPlayPause(client, entityId, m.playing).catch((err) => console.warn("Přehrávač: služba selhala", err));
            }}
          >
            <Icon name={m.playing ? "pause" : "play"} size={20} strokeWidth={2} />
          </button>
        )}
      </div>
    </>
  );
}

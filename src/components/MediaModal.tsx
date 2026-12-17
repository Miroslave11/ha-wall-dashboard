import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { HassEntity } from "home-assistant-js-websocket";
import { useConfig, useEntity, useHass } from "../ha/HassContext";
import { mediaMute, mediaNext, mediaPlayPause, mediaPlayPlaylist, mediaPrevious, mediaSeek, mediaVolume } from "../ha/actions";
import { MEDIA_STATES, formatMediaTime, mediaInfo, mediaPosition } from "../utils/media";
import { Icon } from "./Icon";
import { LightSlider } from "./LightSlider";

/** Jak dlouho nejvýš ukazovat „čekám na televizi“ po klepnutí, když HA stav nepotvrdí (ms). */
const PENDING_MS = 2500;
/** Jak dlouho po posunu držet taženou pozici, než se vrátí k pozici z HA (ms). */
const SEEK_SETTLE = 1500;

/**
 * Okamžitá odezva tlačítka: po klepnutí `pending`, dokud se nezmění `dep` (stav z HA),
 * nejvýš PENDING_MS. UI dál ukazuje jen skutečný stav, tohle je jen zvýraznění stisku.
 */
export function usePending(dep: unknown): [boolean, () => void] {
  const [pending, setPending] = useState(false);
  useEffect(() => setPending(false), [dep]);
  useEffect(() => {
    if (!pending) return;
    const t = window.setTimeout(() => setPending(false), PENDING_MS);
    return () => window.clearTimeout(t);
  }, [pending]);
  return [pending, () => setPending(true)];
}

/** Obal alba; bez obrázku (nebo když se nenačte) ikona hudby. */
export function MediaCover({ picture, size }: { picture?: string; size: "sm" | "lg" }) {
  const [failed, setFailed] = useState<string | null>(null);
  const ok = picture && failed !== picture;
  return (
    <span className={`media-cover media-cover--${size}`} aria-hidden="true">
      {ok ? <img src={picture} alt="" decoding="async" onError={() => setFailed(picture)} /> : <Icon name="music" size={size === "lg" ? 48 : 22} />}
    </span>
  );
}

/** Překreslí komponentu každou sekundu, dokud `active` (průběh skladby se dopočítává v tabletu). */
function useTick(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

/** Průběh skladby: posuvník (posun jen po puštění prstu) a časy. */
function MediaProgress({ entity, duration, canSeek, onSeek }: { entity: HassEntity | undefined; duration?: number; canSeek: boolean; onSeek: (s: number) => void }) {
  const now = useTick(entity?.state === "playing");
  const [draft, setDraft] = useState<number | null>(null);
  const settle = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(settle.current), []);
  const pos = mediaPosition(entity, now);
  if (!duration || pos === undefined) return null;
  const shown = draft ?? pos;

  const commit = () => {
    if (draft === null) return;
    onSeek(draft);
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => setDraft(null), SEEK_SETTLE);
  };

  return (
    <div className="media-progress">
      <input
        type="range"
        className="light-range media-range"
        min={0}
        max={Math.round(duration)}
        step={1}
        value={Math.round(shown)}
        disabled={!canSeek}
        aria-label="Průběh skladby"
        aria-valuetext={`${formatMediaTime(shown)} z ${formatMediaTime(duration)}`}
        style={{ "--fill": `${(shown / duration) * 100}%` } as CSSProperties}
        onChange={(e) => {
          window.clearTimeout(settle.current);
          setDraft(Number(e.target.value));
        }}
        onPointerUp={commit}
        onKeyUp={commit}
      />
      <div className="media-times">
        <span>{formatMediaTime(shown)}</span>
        <span>{formatMediaTime(duration)}</span>
      </div>
    </div>
  );
}

/** Panel Právě hraje: skladba, ovládání, hlasitost a oblíbené playlisty (dlouhý stisk na televizi, řádek v kartě). */
export function MediaModal({ onClose }: { onClose: () => void }) {
  const { client } = useHass();
  const { media } = useConfig();
  const entity = useEntity(media?.entity);
  const m = mediaInfo(entity, client?.hassUrl ?? "");
  const [playPending, markPlay] = usePending(m.state);
  const [skipPending, markSkip] = usePending(m.title);
  const [playlistPending, setPlaylistPending] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // playlist se považuje za spuštěný, jakmile se změní skladba (nebo po chvíli)
  useEffect(() => setPlaylistPending(null), [m.title]);
  useEffect(() => {
    if (!playlistPending) return;
    const t = window.setTimeout(() => setPlaylistPending(null), PENDING_MS * 2);
    return () => window.clearTimeout(t);
  }, [playlistPending]);

  if (!media) return null;
  const name = media.name ?? String(entity?.attributes.friendly_name ?? "Televize");
  const call = (p: Promise<unknown> | undefined) => p?.catch((err) => console.warn("Přehrávač: služba selhala", err));
  const unavailable = !entity || m.state === "unavailable" || m.state === "unknown";

  return (
    <div className="chart-backdrop" role="dialog" aria-modal="true" aria-label={`Přehrávač: ${name}`} onClick={onClose}>
      <div className="chart-modal media-modal" onClick={(e) => e.stopPropagation()}>
        <div className="chart-head">
          <Icon name="tv" size={20} strokeWidth={1.8} style={{ color: "var(--accent)" }} />
          <h2 className="chart-title">{name}</h2>
          {m.app && <span className="media-app">{m.app}</span>}
          <button className="icon-btn" type="button" onClick={onClose} aria-label="Zavřít">
            <Icon name="close" size={20} />
          </button>
        </div>

        {m.title ? (
          <div className="media-main">
            <MediaCover picture={m.picture} size="lg" />
            <div className="media-info">
              <div className="media-state">{MEDIA_STATES[m.state] ?? m.state}</div>
              <h3 className="media-title">{m.title}</h3>
              {m.artist && <div className="media-artist">{m.artist}</div>}
              {m.album && <div className="media-album">{m.album}</div>}
              <MediaProgress entity={entity} duration={m.duration} canSeek={m.can.seek} onSeek={(s) => client && call(mediaSeek(client, media.entity, s))} />
              <div className="media-controls">
                <button
                  type="button"
                  className={`media-btn${skipPending ? " media-btn--pending" : ""}`}
                  disabled={!m.can.previous}
                  aria-label="Předchozí skladba"
                  onClick={() => {
                    markSkip();
                    if (client) call(mediaPrevious(client, media.entity));
                  }}
                >
                  <Icon name="skipPrev" size={24} />
                </button>
                <button
                  type="button"
                  className={`media-btn media-btn--main${playPending ? " media-btn--pending" : ""}`}
                  disabled={!m.can.playPause}
                  aria-label={m.playing ? "Pozastavit" : "Přehrát"}
                  onClick={() => {
                    markPlay();
                    if (client) call(mediaPlayPause(client, media.entity, m.playing));
                  }}
                >
                  <Icon name={m.playing ? "pause" : "play"} size={30} strokeWidth={2} />
                </button>
                <button
                  type="button"
                  className={`media-btn${skipPending ? " media-btn--pending" : ""}`}
                  disabled={!m.can.next}
                  aria-label="Další skladba"
                  onClick={() => {
                    markSkip();
                    if (client) call(mediaNext(client, media.entity));
                  }}
                >
                  <Icon name="skipNext" size={24} />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <p className="chart-empty">
            {unavailable
              ? "Přehrávač televize není dostupný. Zapněte televizi."
              : `${MEDIA_STATES[m.state] ?? m.state}. Pusťte na televizi Spotify${media.playlists?.length ? " nebo vyberte playlist" : ""}.`}
          </p>
        )}

        {m.can.volume && m.volume !== undefined && (
          <div className="media-volume">
            <button
              type="button"
              className={`icon-btn${m.muted ? " icon-btn--on" : ""}`}
              disabled={!m.can.mute}
              aria-label={m.muted ? "Zrušit ztlumení" : "Ztlumit"}
              aria-pressed={m.muted}
              onClick={() => client && call(mediaMute(client, media.entity, !m.muted))}
            >
              <Icon name={m.muted || m.volume === 0 ? "volumeOff" : "volume"} size={20} />
            </button>
            <LightSlider label="Hlasitost" value={m.volume} min={0} max={100} onCommit={(v) => client && call(mediaVolume(client, media.entity, v))} format={(v) => `${v} %`} />
          </div>
        )}

        {!!media.playlists?.length && (
          <div className="media-playlists" role="group" aria-label="Oblíbené playlisty">
            {media.playlists.map((p) => (
              <button
                key={p.uri}
                type="button"
                className={`btn-pill${playlistPending === p.uri ? " btn-pill--active media-btn--pending" : ""}`}
                onClick={() => {
                  setPlaylistPending(p.uri);
                  if (client) call(mediaPlayPlaylist(client, media.playlistEntity ?? media.entity, p.uri));
                }}
              >
                <Icon name="music" size={16} />
                {p.name}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

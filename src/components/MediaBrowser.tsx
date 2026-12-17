import { useEffect, useRef, useState, type ReactNode } from "react";
import { mediaQueue } from "../ha/actions";
import { useHass } from "../ha/HassContext";
import type { MediaNode } from "../ha/types";
import { useLongPress } from "../hooks/useLongPress";
import { czPlural } from "../utils/format";
import { formatMediaTime, mediaPictureUrl } from "../utils/media";
import {
  MEDIA_CLASS_LABELS,
  MEDIA_LIST_LIMIT,
  groupMediaResults,
  isMediaContainer,
  librarySections,
  playNowMode,
  type EnqueueMode,
  type MediaQueue,
  type QueueTrack,
} from "../utils/mediaBrowse";
import { Icon, type IconName } from "./Icon";

/**
 * Výběr hudby v přehrávači (Music Assistant): Hledat, Knihovna a Fronta.
 * Klepnutí na skladbu ji přehraje, na album / playlist / interpreta otevře jeho obsah;
 * dlouhý stisk nebo tlačítko ⋯ nabídne Přehrát hned / jako další / na konec fronty.
 */

/** Přehrát položku (`mode` = jak ji zařadit do fronty). */
export type MediaPlay = (node: MediaNode, mode: EnqueueMode) => void;
/** Otevřít nabídku akcí položky. */
type MediaMenu = (node: MediaNode) => void;

const CLASS_ICON: Record<string, IconName> = {
  artist: "person",
  album: "disc",
  playlist: "playlist",
  track: "music",
};

/** Ikona oddílu knihovny (id složky Music Assistantu). */
const SECTION_ICON: Record<string, IconName> = {
  playlists: "playlist",
  albums: "disc",
  artists: "person",
  tracks: "music",
  radio: "music",
};

/** Obal alba / obrázek položky; bez obrázku (nebo když se nenačte) ikona. */
export function MediaCover({ picture, size, icon = "music", round }: { picture?: string; size: "xs" | "sm" | "md" | "lg"; icon?: IconName; round?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  const ok = picture && failed !== picture;
  const iconSize = { xs: 18, sm: 22, md: 40, lg: 48 }[size];
  return (
    <span className={`media-cover media-cover--${size}${round ? " media-cover--round" : ""}`} aria-hidden="true">
      {ok ? <img src={picture} alt="" decoding="async" loading="lazy" onError={() => setFailed(picture)} /> : <Icon name={icon} size={iconSize} />}
    </span>
  );
}

/** Adresa obrázku položky (relativní cestu z HA doplní o adresu HA). */
function useThumb(thumbnail: string | undefined): string | undefined {
  const { client } = useHass();
  return mediaPictureUrl(thumbnail, client?.hassUrl ?? "");
}

/** Dlaždice alba, playlistu, interpreta nebo oddílu knihovny. */
function MediaTile({ node, icon, onOpen, onMenu }: { node: MediaNode; icon?: IconName; onOpen: (n: MediaNode) => void; onMenu: MediaMenu }) {
  const thumb = useThumb(node.thumbnail);
  const lp = useLongPress(() => node.canPlay && onMenu(node));
  const round = node.mediaClass === "artist";
  return (
    <button type="button" className="media-tile" {...lp.bind} onClick={lp.click(() => onOpen(node))}>
      <MediaCover picture={thumb} size="md" icon={icon ?? CLASS_ICON[node.mediaClass] ?? "music"} round={round} />
      <span className="media-tile-title">{node.title}</span>
      {MEDIA_CLASS_LABELS[node.mediaClass] && !icon && <span className="media-tile-sub">{MEDIA_CLASS_LABELS[node.mediaClass]}</span>}
    </button>
  );
}

/** Řádek skladby: klepnutí přehraje, dlouhý stisk nebo ⋯ nabídne zařazení do fronty. */
function MediaTrackRow({ node, onPlay, onMenu }: { node: MediaNode; onPlay: MediaPlay; onMenu: MediaMenu }) {
  const thumb = useThumb(node.thumbnail);
  const lp = useLongPress(() => node.canPlay && onMenu(node));
  return (
    <div className="media-track">
      <button
        type="button"
        className="media-track-main"
        disabled={!node.canPlay}
        aria-label={`Přehrát: ${node.title}`}
        {...lp.bind}
        onClick={lp.click(() => onPlay(node, playNowMode(node)))}
      >
        <MediaCover picture={thumb} size="xs" icon={CLASS_ICON[node.mediaClass] ?? "music"} />
        <span className="media-track-title">{node.title}</span>
      </button>
      {node.canPlay && (
        <button type="button" className="icon-btn" aria-label={`Další možnosti: ${node.title}`} onClick={() => onMenu(node)}>
          <Icon name="more" size={20} />
        </button>
      )}
    </div>
  );
}

/** Položky: alba, playlisty a interpreti jako dlaždice, skladby jako řádky (nejvýš MEDIA_LIST_LIMIT). */
function MediaNodes({ nodes, onOpen, onPlay, onMenu }: { nodes: MediaNode[]; onOpen: (n: MediaNode) => void; onPlay: MediaPlay; onMenu: MediaMenu }) {
  const shown = nodes.slice(0, MEDIA_LIST_LIMIT);
  const containers = shown.filter(isMediaContainer);
  const leaves = shown.filter((n) => !isMediaContainer(n));
  return (
    <>
      {containers.length > 0 && (
        <div className="media-grid">
          {containers.map((n) => (
            <MediaTile key={n.contentId} node={n} onOpen={onOpen} onMenu={onMenu} />
          ))}
        </div>
      )}
      {leaves.length > 0 && (
        <div className="media-tracks">
          {leaves.map((n) => (
            <MediaTrackRow key={n.contentId} node={n} onPlay={onPlay} onMenu={onMenu} />
          ))}
        </div>
      )}
      {nodes.length > MEDIA_LIST_LIMIT && (
        <p className="media-note">
          Zobrazeno prvních {MEDIA_LIST_LIMIT} z {nodes.length}. Ostatní najdete v záložce Hledat.
        </p>
      )}
    </>
  );
}

/** Obsah otevřeného alba, playlistu, interpreta nebo oddílu knihovny; u přehratelných tlačítka pro celek. */
function MediaDetail({
  node,
  entityId,
  cache,
  onBack,
  onOpen,
  onPlay,
  onMenu,
}: {
  node: MediaNode;
  entityId: string;
  cache: Map<string, MediaNode>;
  onBack: () => void;
  onOpen: (n: MediaNode) => void;
  onPlay: MediaPlay;
  onMenu: MediaMenu;
}) {
  const { client } = useHass();
  const thumb = useThumb(node.thumbnail);
  const [data, setData] = useState<MediaNode | null>(() => cache.get(node.contentId) ?? null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!client || cache.has(node.contentId)) return;
    let live = true;
    setError(false);
    client
      .browseMedia(entityId, node.contentId, node.contentType)
      .then((d) => {
        cache.set(node.contentId, d);
        if (live) setData(d);
      })
      .catch((err) => {
        console.warn("Přehrávač: procházení selhalo", err);
        if (live) setError(true);
      });
    return () => {
      live = false;
    };
  }, [client, entityId, node.contentId, node.contentType, cache]);

  const children = data?.children ?? [];
  return (
    <div className="media-scroll">
      <div className="media-detail-head">
        <button type="button" className="icon-btn" aria-label="Zpět" onClick={onBack}>
          <Icon name="chevronLeft" size={22} />
        </button>
        {node.mediaClass !== "directory" && <MediaCover picture={thumb} size="sm" icon={CLASS_ICON[node.mediaClass] ?? "music"} round={node.mediaClass === "artist"} />}
        <div className="media-detail-title">
          <h3>{node.title}</h3>
          {data && <span>{`${children.length} ${czPlural(children.length, "položka", "položky", "položek")}`}</span>}
        </div>
      </div>
      {node.canPlay && (
        <div className="media-detail-actions">
          <button type="button" className="btn-pill btn-pill--active" onClick={() => onPlay(node, "replace")}>
            <Icon name="play" size={16} />
            Přehrát
          </button>
          <button type="button" className="btn-pill" onClick={() => onPlay(node, "next")}>
            <Icon name="skipNext" size={16} />
            Jako další
          </button>
          <button type="button" className="btn-pill" onClick={() => onPlay(node, "add")}>
            <Icon name="queue" size={16} />
            Na konec fronty
          </button>
        </div>
      )}
      {error ? (
        <p className="media-note">Nepodařilo se načíst. Zkontrolujte Music Assistant.</p>
      ) : !data ? (
        <p className="media-note">Načítám…</p>
      ) : children.length === 0 ? (
        <p className="media-note">Tady nic není.</p>
      ) : (
        <MediaNodes nodes={children} onOpen={onOpen} onPlay={onPlay} onMenu={onMenu} />
      )}
    </div>
  );
}

/**
 * Procházení s návratem: úvodní obsah (`home`, zůstává připojený, takže si drží hledání i posun)
 * a nad ním otevřená alba / playlisty / interpreti.
 */
function MediaExplorer({ entityId, home, onPlay, onMenu }: { entityId: string; home: (open: (n: MediaNode) => void) => ReactNode; onPlay: MediaPlay; onMenu: MediaMenu }) {
  const [stack, setStack] = useState<MediaNode[]>([]);
  const cache = useRef(new Map<string, MediaNode>()).current;
  const open = (n: MediaNode) => setStack((s) => [...s, n]);
  const top = stack.at(-1);
  return (
    <>
      <div className="media-scroll" hidden={!!top}>
        {home(open)}
      </div>
      {top && (
        <MediaDetail
          key={`${stack.length}:${top.contentId}`}
          node={top}
          entityId={entityId}
          cache={cache}
          onBack={() => setStack((s) => s.slice(0, -1))}
          onOpen={open}
          onPlay={onPlay}
          onMenu={onMenu}
        />
      )}
    </>
  );
}

/** Záložka Hledat: výsledky během psaní (po krátké pauze), po skupinách. */
export function MediaSearch({ entityId, onPlay, onMenu }: { entityId: string; onPlay: MediaPlay; onMenu: MediaMenu }) {
  const { client } = useHass();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MediaNode[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    const q = query.trim();
    const id = ++seq.current;
    if (q.length < 2 || !client) {
      setResults(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const t = window.setTimeout(() => {
      client
        .searchMedia(entityId, q)
        .then((r) => {
          if (id !== seq.current) return;
          setResults(r);
          setError(false);
        })
        .catch((err) => {
          console.warn("Přehrávač: hledání selhalo", err);
          if (id === seq.current) setError(true);
        })
        .finally(() => id === seq.current && setLoading(false));
    }, 400);
    return () => window.clearTimeout(t);
  }, [query, client, entityId]);

  return (
    <MediaExplorer
      entityId={entityId}
      onPlay={onPlay}
      onMenu={onMenu}
      home={(open) => (
        <>
          <label className="media-search">
            <Icon name="search" size={20} />
            <input
              type="search"
              value={query}
              placeholder="Skladba, album nebo interpret"
              aria-label="Hledat hudbu"
              enterKeyHint="search"
              autoComplete="off"
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button type="button" className="icon-btn" aria-label="Smazat hledání" onClick={() => setQuery("")}>
                <Icon name="close" size={18} />
              </button>
            )}
          </label>
          {error ? (
            <p className="media-note">Hledání se nepovedlo. Zkontrolujte Music Assistant.</p>
          ) : results === null ? (
            <p className="media-note">{loading ? "Hledám…" : "Napište aspoň dvě písmena názvu skladby, alba nebo interpreta."}</p>
          ) : results.length === 0 ? (
            <p className="media-note">{loading ? "Hledám…" : "Nic nenalezeno."}</p>
          ) : (
            groupMediaResults(results).map((g) => (
              <section key={g.key} className="media-group">
                <h4>{g.label}</h4>
                <MediaNodes nodes={g.items} onOpen={open} onPlay={onPlay} onMenu={onMenu} />
              </section>
            ))
          )}
        </>
      )}
    />
  );
}

/** Záložka Knihovna: oddíly Music Assistantu (playlisty, alba, interpreti, skladby…). */
export function MediaLibrary({ entityId, onPlay, onMenu }: { entityId: string; onPlay: MediaPlay; onMenu: MediaMenu }) {
  const { client } = useHass();
  const [sections, setSections] = useState<MediaNode[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!client) return;
    let live = true;
    client
      .browseMedia(entityId)
      .then((root) => live && setSections(librarySections(root)))
      .catch((err) => {
        console.warn("Přehrávač: knihovna se nenačetla", err);
        if (live) setError(true);
      });
    return () => {
      live = false;
    };
  }, [client, entityId]);

  return (
    <MediaExplorer
      entityId={entityId}
      onPlay={onPlay}
      onMenu={onMenu}
      home={(open) =>
        error ? (
          <p className="media-note">Knihovna se nenačetla. Zkontrolujte Music Assistant.</p>
        ) : !sections ? (
          <p className="media-note">Načítám…</p>
        ) : sections.length === 0 ? (
          <p className="media-note">Knihovna je prázdná. Přidejte v Music Assistantu hudební zdroj (např. Spotify).</p>
        ) : (
          <div className="media-grid">
            {sections.map((s) => (
              <MediaTile key={s.contentId} node={s} icon={SECTION_ICON[s.contentId] ?? "library"} onOpen={open} onMenu={onMenu} />
            ))}
          </div>
        )
      }
    />
  );
}

/** Řádek skladby ve frontě. */
function QueueRow({ track, now }: { track: QueueTrack; now?: boolean }) {
  const thumb = useThumb(track.image);
  return (
    <div className={`media-track media-queue-row${now ? " media-queue-row--now" : ""}`}>
      <MediaCover picture={thumb} size="xs" />
      <span className="media-track-title">
        {track.title}
        {track.artist && <small>{track.artist}</small>}
      </span>
      {track.duration !== undefined && <span className="media-queue-time">{formatMediaTime(track.duration)}</span>}
    </div>
  );
}

/** Záložka Fronta: co hraje a co bude dál (obnoví se se změnou skladby, `refreshKey`). */
export function MediaQueueView({ entityId, refreshKey }: { entityId: string; refreshKey: unknown }) {
  const { client } = useHass();
  const [queue, setQueue] = useState<MediaQueue | null | undefined>(undefined);

  useEffect(() => {
    if (!client) return;
    let live = true;
    mediaQueue(client, entityId)
      .then((q) => live && setQueue(q ?? null))
      .catch(() => live && setQueue(null));
    return () => {
      live = false;
    };
  }, [client, entityId, refreshKey]);

  if (queue === undefined) return <p className="media-note">Načítám…</p>;
  if (!queue || !queue.current)
    return <p className="media-note">Fronta je vidět, jen když hraje hudba spuštěná přes Music Assistant (z Hledat nebo Knihovny).</p>;
  const flags = [queue.shuffle && "náhodně", queue.repeat === "all" && "opakovat vše", queue.repeat === "one" && "opakovat skladbu"].filter(Boolean);
  return (
    <div className="media-scroll">
      <section className="media-group">
        <h4>Teď hraje</h4>
        <QueueRow track={queue.current} now />
      </section>
      {queue.upcoming.length > 0 && (
        <section className="media-group">
          <h4>Další na řadě</h4>
          <div className="media-tracks">
            {queue.upcoming.map((t, i) => (
              <QueueRow key={`${t.id}:${i}`} track={t} />
            ))}
          </div>
        </section>
      )}
      <p className="media-note">
        Ve frontě {queue.count} {czPlural(queue.count, "skladba", "skladby", "skladeb")}
        {flags.length ? ` · ${flags.join(" · ")}` : ""}.
      </p>
    </div>
  );
}

/** Nabídka akcí položky (dlouhý stisk nebo ⋯): přehrát hned, jako další, na konec fronty. */
export function MediaActionSheet({ node, onPlay, onClose }: { node: MediaNode; onPlay: MediaPlay; onClose: () => void }) {
  const thumb = useThumb(node.thumbnail);
  return (
    <div className="media-sheet-backdrop" onClick={onClose}>
      <div className="media-sheet" role="menu" aria-label={node.title} onClick={(e) => e.stopPropagation()}>
        <div className="media-sheet-head">
          <MediaCover picture={thumb} size="sm" icon={CLASS_ICON[node.mediaClass] ?? "music"} round={node.mediaClass === "artist"} />
          <b>{node.title}</b>
        </div>
        <button type="button" role="menuitem" className="media-sheet-btn" onClick={() => onPlay(node, playNowMode(node))}>
          <Icon name="play" size={20} />
          Přehrát hned
        </button>
        <button type="button" role="menuitem" className="media-sheet-btn" onClick={() => onPlay(node, "next")}>
          <Icon name="skipNext" size={20} />
          Přehrát jako další
        </button>
        <button type="button" role="menuitem" className="media-sheet-btn" onClick={() => onPlay(node, "add")}>
          <Icon name="queue" size={20} />
          Přidat na konec fronty
        </button>
        <button type="button" className="media-sheet-btn media-sheet-btn--cancel" onClick={onClose}>
          Zrušit
        </button>
      </div>
    </div>
  );
}

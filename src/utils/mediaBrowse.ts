import type { MediaNode } from "../ha/types";

/**
 * Procházení a hledání hudby (Music Assistant přes `media_player/browse_media` a `search_media`),
 * fronta (`music_assistant.get_queue`). Čisté funkce bez DOM, testované v mediaBrowse.test.ts.
 */

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : undefined);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const obj = (v: unknown): Record<string, unknown> | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined);

/** Položka BrowseMedia z HA (snake_case) → `MediaNode`. */
export function parseMediaNode(raw: unknown): MediaNode {
  const r = obj(raw) ?? {};
  const children = Array.isArray(r.children) ? r.children.map(parseMediaNode) : undefined;
  return {
    title: str(r.title) ?? "",
    mediaClass: str(r.media_class) ?? "directory",
    contentId: typeof r.media_content_id === "string" ? r.media_content_id : "",
    contentType: str(r.media_content_type) ?? "music",
    canPlay: r.can_play === true,
    canExpand: r.can_expand === true,
    thumbnail: str(r.thumbnail),
    ...(children ? { children } : {}),
  };
}

/** Oddíly knihovny Music Assistantu (id složky v kořeni procházení) česky a v pořadí, jak se ukazují. */
export const LIBRARY_SECTIONS: Array<[id: string, label: string]> = [
  ["playlists", "Playlisty"],
  ["albums", "Alba"],
  ["artists", "Interpreti"],
  ["tracks", "Skladby"],
  ["radio", "Rádia"],
];

/**
 * Oddíly knihovny z kořene procházení: jen hudba z Music Assistantu (bez kamer, TTS a jiných zdrojů HA),
 * přejmenované česky. Přehrávač bez nich (jiná integrace) → složky, které nejsou `media-source://`.
 */
export function librarySections(root: MediaNode): MediaNode[] {
  const children = root.children ?? [];
  const known = LIBRARY_SECTIONS.flatMap(([id, label]) => {
    const c = children.find((n) => n.contentId === id);
    return c ? [{ ...c, title: label }] : [];
  });
  if (known.length) return known;
  return children.filter((n) => n.canExpand && !n.contentId.startsWith("media-source://"));
}

/** Skupiny výsledků hledání: třída médií → nadpis. */
const GROUPS: Array<[cls: string, label: string]> = [
  ["track", "Skladby"],
  ["album", "Alba"],
  ["artist", "Interpreti"],
  ["playlist", "Playlisty"],
];

export interface MediaGroup {
  key: string;
  label: string;
  items: MediaNode[];
}

/** Výsledky hledání po skupinách (Skladby, Alba, Interpreti, Playlisty, Ostatní); prázdné skupiny vynechá. */
export function groupMediaResults(nodes: MediaNode[]): MediaGroup[] {
  const groups = GROUPS.map(([key, label]) => ({ key, label, items: nodes.filter((n) => n.mediaClass === key) }));
  const known = new Set(GROUPS.map(([k]) => k));
  groups.push({ key: "other", label: "Ostatní", items: nodes.filter((n) => !known.has(n.mediaClass)) });
  return groups.filter((g) => g.items.length > 0);
}

/** Album, playlist, interpret nebo složka: klepnutí otevře obsah (skladba se klepnutím přehraje). */
export function isMediaContainer(n: MediaNode): boolean {
  return n.canExpand && n.mediaClass !== "track";
}

/** Jak zařadit do fronty (`enqueue` u `media_player.play_media`). */
export type EnqueueMode = "play" | "replace" | "next" | "add";

/**
 * „Přehrát hned“: album, playlist či interpret nahradí frontu (hraje celé), skladba se přehraje hned
 * a fronta zůstane (po ní hraje dál to, co hrálo).
 */
export function playNowMode(n: MediaNode): EnqueueMode {
  return isMediaContainer(n) ? "replace" : "play";
}

/** Česky pro hlášku po akci. */
export function enqueueMessage(mode: EnqueueMode, title: string): string {
  if (mode === "next") return `Jako další: ${title}`;
  if (mode === "add") return `Přidáno do fronty: ${title}`;
  return `Hraje: ${title}`;
}

/** Druh položky česky (podtitulek dlaždice). */
export const MEDIA_CLASS_LABELS: Record<string, string> = {
  track: "Skladba",
  album: "Album",
  artist: "Interpret",
  playlist: "Playlist",
  podcast: "Podcast",
  directory: "Složka",
};

/** Nejvýš tolik položek se vykreslí najednou (knihovna může mít tisíce skladeb, zbytek najde hledání). */
export const MEDIA_LIST_LIMIT = 200;

/* ---------- Fronta (music_assistant.get_queue) ---------- */

export interface QueueTrack {
  id: string;
  title: string;
  artist?: string;
  album?: string;
  image?: string;
  /** Délka v sekundách. */
  duration?: number;
}

export interface MediaQueue {
  /** Počet skladeb ve frontě. */
  count: number;
  currentIndex?: number;
  current?: QueueTrack;
  /** Co bude hrát dál (celý zbytek fronty, nebo jen další skladba, když HA seznam nevrátí). */
  upcoming: QueueTrack[];
  shuffle: boolean;
  repeat?: string;
}

/** Položka fronty Music Assistantu → `QueueTrack`. */
export function parseQueueItem(raw: unknown): QueueTrack | undefined {
  const r = obj(raw);
  if (!r) return undefined;
  const mi = obj(r.media_item);
  const artists = Array.isArray(mi?.artists) ? mi.artists.map((a) => str(obj(a)?.name)).filter((a): a is string => !!a) : [];
  return {
    id: str(r.queue_item_id) ?? str(mi?.uri) ?? str(r.name) ?? "",
    title: str(mi?.name) ?? str(r.name) ?? "",
    artist: artists.length ? artists.join(", ") : undefined,
    album: str(obj(mi?.album)?.name),
    image: str(mi?.image),
    duration: num(r.duration),
  };
}

/** Odpověď služby entity je v HA podle entity (`{entity_id: {...}}`); starší podoba bez obalu taky projde. */
function unwrap(raw: unknown, entityId: string): Record<string, unknown> | undefined {
  const r = obj(raw);
  return obj(r?.[entityId]) ?? r;
}

/** Odpověď `music_assistant.get_queue` → `MediaQueue`; bez fronty undefined. */
export function parseQueue(raw: unknown, entityId: string): MediaQueue | undefined {
  const q = unwrap(raw, entityId);
  if (!q || !("current_item" in q || "items" in q)) return undefined;
  const next = parseQueueItem(q.next_item);
  const listed = queueItems(raw, entityId);
  return {
    count: num(q.items) ?? 0,
    currentIndex: num(q.current_index),
    current: parseQueueItem(q.current_item),
    upcoming: listed ?? (next ? [next] : []),
    shuffle: q.shuffle_enabled === true,
    repeat: str(q.repeat_mode),
  };
}

/** Seznam skladeb z odpovědi `get_queue` s `limit` (`queue_items`); bez něj undefined. */
export function queueItems(raw: unknown, entityId: string): QueueTrack[] | undefined {
  const q = unwrap(raw, entityId);
  if (!Array.isArray(q?.queue_items)) return undefined;
  return q.queue_items.map(parseQueueItem).filter((t): t is QueueTrack => !!t);
}

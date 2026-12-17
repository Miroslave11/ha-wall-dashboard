import type { HassEntity } from "home-assistant-js-websocket";

/** Bity `supported_features` entity media_player (MediaPlayerEntityFeature v HA). */
export const MEDIA_FEATURE = {
  PAUSE: 1,
  SEEK: 2,
  VOLUME_SET: 4,
  VOLUME_MUTE: 8,
  PREVIOUS_TRACK: 16,
  NEXT_TRACK: 32,
  TURN_ON: 128,
  TURN_OFF: 256,
  PLAY_MEDIA: 512,
  PLAY: 16384,
  BROWSE_MEDIA: 131072,
  MEDIA_ENQUEUE: 2097152,
  SEARCH_MEDIA: 4194304,
} as const;

/** Umí přehrávač funkci `bit` (`supported_features`)? */
export function mediaHas(e: HassEntity | undefined, bit: number): boolean {
  const f = e?.attributes.supported_features;
  return typeof f === "number" && (f & bit) !== 0;
}

/**
 * Který přehrávač ukazovat a ovládat: hudbu spuštěnou přes Music Assistant (hraje nebo je pozastavená)
 * ovládá jeho přehrávač, jinak hlavní přehrávač televize (Spotify spuštěné přímo na televizi).
 */
export function pickMediaEntity(mainId: string, main: HassEntity | undefined, musicId: string | undefined, music: HassEntity | undefined): string {
  if (!musicId || musicId === mainId || !music) return mainId;
  const musicActive = ["playing", "paused", "buffering"].includes(music.state) && !!music.attributes.media_title;
  const mainPlaying = main?.state === "playing" || main?.state === "buffering";
  return musicActive && !(mainPlaying && music.state !== "playing") ? musicId : mainId;
}

/** Stavy přehrávače česky. */
export const MEDIA_STATES: Record<string, string> = {
  playing: "Hraje",
  paused: "Pozastaveno",
  buffering: "Načítá",
  idle: "Nic nehraje",
  on: "Zapnuto",
  off: "Vypnuto",
  standby: "Vypnuto",
  unavailable: "Nedostupné",
  unknown: "Nedostupné",
};

export interface MediaInfo {
  state: string;
  /** Hraje, nebo je pozastavená skladba (je co ukázat v kartě Právě hraje). */
  active: boolean;
  playing: boolean;
  title?: string;
  artist?: string;
  album?: string;
  /** Aplikace, ze které hraje, např. "Spotify". */
  app?: string;
  /** Obal alba jako úplná adresa (relativní cestu z HA doplní o adresu HA). */
  picture?: string;
  /** Hlasitost 0–100. */
  volume?: number;
  muted: boolean;
  /** Délka skladby v sekundách. */
  duration?: number;
  /** Co přehrávač umí (podle `supported_features`). */
  can: { playPause: boolean; next: boolean; previous: boolean; volume: boolean; mute: boolean; seek: boolean };
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : undefined);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/** Adresa obalu: absolutní nechá, relativní (/api/media_player_proxy/…) doplní o adresu HA. */
export function mediaPictureUrl(pic: unknown, hassUrl: string): string | undefined {
  const p = str(pic);
  if (!p) return undefined;
  if (/^(https?:|data:)/.test(p)) return p;
  return hassUrl ? `${hassUrl}${p.startsWith("/") ? "" : "/"}${p}` : undefined;
}

/** Co přehrávač právě dělá a co umí, ve tvaru pro kartu a panel. */
export function mediaInfo(e: HassEntity | undefined, hassUrl: string): MediaInfo {
  const a = e?.attributes ?? {};
  const state = e?.state ?? "unavailable";
  const f = num(a.supported_features) ?? 0;
  const has = (bit: number) => (f & bit) !== 0;
  const title = str(a.media_title);
  const playing = state === "playing" || state === "buffering";
  const vol = num(a.volume_level);
  return {
    state,
    active: (playing || state === "paused") && !!title,
    playing,
    title,
    artist: str(a.media_artist) ?? str(a.media_album_artist) ?? str(a.media_series_title),
    album: str(a.media_album_name),
    app: str(a.app_name) ?? str(a.source),
    picture: mediaPictureUrl(a.entity_picture, hassUrl),
    volume: vol === undefined ? undefined : Math.round(vol * 100),
    muted: a.is_volume_muted === true,
    duration: num(a.media_duration),
    can: {
      playPause: has(MEDIA_FEATURE.PAUSE) || has(MEDIA_FEATURE.PLAY),
      next: has(MEDIA_FEATURE.NEXT_TRACK),
      previous: has(MEDIA_FEATURE.PREVIOUS_TRACK),
      volume: has(MEDIA_FEATURE.VOLUME_SET),
      mute: has(MEDIA_FEATURE.VOLUME_MUTE),
      seek: has(MEDIA_FEATURE.SEEK),
    },
  };
}

/**
 * Pozice ve skladbě (s) v čase `now`. HA pošle `media_position` jen při změně (s časem
 * `media_position_updated_at`), během přehrávání se tedy dopočítává v tabletu.
 */
export function mediaPosition(e: HassEntity | undefined, now: number): number | undefined {
  const a = e?.attributes ?? {};
  const pos = num(a.media_position);
  if (pos === undefined) return undefined;
  const updated = Date.parse(String(a.media_position_updated_at ?? ""));
  const running = e?.state === "playing" && Number.isFinite(updated);
  const p = running ? pos + Math.max(0, now - updated) / 1000 : pos;
  const d = num(a.media_duration);
  return d === undefined ? p : Math.min(p, d);
}

/** Čas skladby: 3:07, nad hodinu 1:02:03. */
export function formatMediaTime(sec: number | undefined): string {
  if (sec === undefined || !Number.isFinite(sec) || sec < 0) return "–:––";
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** Řádek pod názvem skladby: interpret, případně aplikace. */
export function mediaSubtitle(m: MediaInfo): string {
  return [m.artist, m.app].filter(Boolean).join(" · ");
}

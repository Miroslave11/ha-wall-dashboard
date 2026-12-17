import type { HassEntities, HassServiceTarget } from "home-assistant-js-websocket";
import type { HaRegistry } from "../utils/registry";

export type ConnectionStatus = "connecting" | "connected" | "reconnecting" | "error";

export interface HistoryPoint {
  /** čas v ms */
  t: number;
  v: number;
}

export interface ForecastItem {
  datetime: string;
  condition?: string;
  temperature?: number;
  templow?: number;
  /** Úhrn srážek (mm). */
  precipitation?: number;
  /** Pravděpodobnost srážek (%). */
  precipitation_probability?: number;
  wind_speed?: number;
}

/**
 * Položka při procházení a hledání médií (BrowseMedia z HA, `media_player/browse_media`, `search_media`):
 * interpret, album, playlist, skladba nebo složka. `children` jen u procházené složky.
 */
export interface MediaNode {
  title: string;
  /** artist, album, playlist, track, directory, music… */
  mediaClass: string;
  contentId: string;
  contentType: string;
  canPlay: boolean;
  canExpand: boolean;
  thumbnail?: string;
  children?: MediaNode[];
}

/** Druh předpovědi: po dnech nebo po hodinách (hodinovou nemusí každá weather entita umět). */
export type ForecastType = "daily" | "hourly";

/**
 * Společné rozhraní pro skutečné připojení k HA i demo simulaci.
 * Komponenty pracují jen s tímto rozhraním.
 */
export interface HassClient {
  readonly isDemo: boolean;
  /** Adresa HA bez lomítka na konci (pro obrázky z HA, např. mapa vysavače); v demu prázdná. */
  readonly hassUrl: string;
  subscribeEntities(cb: (entities: HassEntities) => void): () => void;
  onStatus(cb: (status: ConnectionStatus) => void): () => void;
  callService(domain: string, service: string, data?: object, target?: HassServiceTarget): Promise<unknown>;
  fetchHistory(entityIds: string[], hours: number): Promise<Record<string, HistoryPoint[]>>;
  subscribeForecast(entityId: string, cb: (forecast: ForecastItem[]) => void, type?: ForecastType): Promise<() => void>;
  /** Oblasti a přiřazení entit k nim (pro výběr entit v Nastavení). Při chybě prázdné. */
  fetchRegistry(): Promise<HaRegistry>;
  /** Data uživatele uložená v HA (frontend/get_user_data); v demu localStorage. */
  loadUserData<T>(key: string): Promise<T | null>;
  /** Uloží data k přihlášenému uživateli HA (frontend/set_user_data); null = smazat. */
  saveUserData(key: string, value: unknown): Promise<void>;
  /**
   * Odběr dat uživatele (frontend/subscribe_user_data): hned pošle aktuální hodnotu a pak každou změnu,
   * i uloženou z jiného zařízení přihlášeného stejným uživatelem. Starší HA bez odběru → kontrola á 1 min.
   */
  subscribeUserData<T>(key: string, cb: (value: T | null) => void): () => void;
  /** Procházení médií přehrávače (`media_player/browse_media`); bez `contentId` kořen. */
  browseMedia(entityId: string, contentId?: string, contentType?: string): Promise<MediaNode>;
  /** Hledání v médiích přehrávače (`media_player/search_media`, např. knihovna Music Assistantu). */
  searchMedia(entityId: string, query: string): Promise<MediaNode[]>;
  /** Služba, která vrací data (WS `call_service` s `return_response`), např. `music_assistant.get_queue`. */
  callServiceResponse<T>(domain: string, service: string, data?: object, target?: HassServiceTarget): Promise<T>;
  close(): void;
  /** Odhlášení (smaže uložené tokeny). V demo režimu nic nedělá. */
  logout(): Promise<void>;
}

import {
  createConnection,
  createLongLivedTokenAuth,
  getAuth,
  subscribeEntities,
  callService,
  ERR_CANNOT_CONNECT,
  ERR_HASS_HOST_REQUIRED,
  ERR_INVALID_AUTH,
  type Auth,
  type AuthData,
  type Connection,
  type HassEntities,
} from "home-assistant-js-websocket";
import type { HassConnectionConfig } from "../config/types";
import type { ConnectionStatus, ForecastItem, ForecastType, HassClient, HistoryPoint } from "./types";
import { isNativeApp } from "../utils/native";
import { parseHistoryResponse, type RawHistoryResponse } from "../utils/history";
import { buildRegistry, EMPTY_REGISTRY, type HaRegistry, type RawArea, type RawDevice, type RawEntityEntry } from "../utils/registry";

const TOKEN_KEY = "ha-wall-dashboard:tokens";

/** Smaže uložené přihlašovací tokeny (např. při změně adresy HA v Nastavení). */
export function clearStoredTokens(): void {
  pendingAuth = null;
  saveTokens(null);
}

function loadTokens(): Promise<AuthData | null> {
  try {
    const raw = localStorage.getItem(TOKEN_KEY);
    return Promise.resolve(raw ? (JSON.parse(raw) as AuthData) : null);
  } catch {
    return Promise.resolve(null);
  }
}

const tokenListeners = new Set<(data: AuthData | null) => void>();

/** Ohlásí uložené přihlášení hned a po každé změně, null = odhlášeno (widgety aplikace v telefonu). */
export function onStoredTokens(cb: (data: AuthData | null) => void): void {
  tokenListeners.add(cb);
  void loadTokens().then(cb);
}

function saveTokens(data: AuthData | null): void {
  tokenListeners.forEach((cb) => cb(data));
  try {
    if (data) localStorage.setItem(TOKEN_KEY, JSON.stringify(data));
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* localStorage nemusí být dostupné – tablet se pak přihlásí znovu */
  }
}

const LOGIN_KEY = "ha-wall-dashboard:login";

/**
 * Uživatel sám zadal adresu a chce se přihlásit. Aplikace v telefonu bez toho na přihlášení nepřesměruje:
 * tlačítko Zpět z přihlašovací stránky by ji hned otevřelo znovu a z aplikace by nešlo nic změnit.
 */
export function requestLogin(): void {
  try {
    sessionStorage.setItem(LOGIN_KEY, "1");
  } catch {
    /* bez sessionStorage se přihlášení spustí až dalším pokusem */
  }
}

function takeLoginRequest(): boolean {
  try {
    const requested = sessionStorage.getItem(LOGIN_KEY) !== null;
    sessionStorage.removeItem(LOGIN_KEY);
    return requested;
  } catch {
    return false;
  }
}

const isCallback = () => location.search.includes("auth_callback=1");

/** Odstraní z adresy kód z přihlášení (platí jen jednou), aby se po obnovení stránky nepoužil znovu. */
function clearCallback(): void {
  if (isCallback()) history.replaceState(null, "", location.pathname);
}

const LOGIN_NEEDED = "Nejste přihlášeni k Home Assistantu. Klepněte na Připojit a přihlásit.";

async function authenticate(cfg: HassConnectionConfig): Promise<Auth> {
  const hassUrl = cfg.url.replace(/\/+$/, "");
  if (cfg.auth === "token") {
    if (!cfg.token) throw new Error("Chybí hass.token v konfiguraci");
    return createLongLivedTokenAuth(hassUrl, cfg.token);
  }
  const native = isNativeApp();
  if (native && !takeLoginRequest() && !isCallback() && (await loadTokens())?.hassUrl !== hassUrl) throw new Error(LOGIN_NEEDED);
  try {
    // Při prvním spuštění přesměruje na přihlašovací stránku HA a vrátí se zpět s ?auth_callback=1&code=…
    const auth = await getAuth({ hassUrl, saveTokens, loadTokens });
    clearCallback();
    return auth;
  } catch (err) {
    clearCallback();
    if (err === ERR_INVALID_AUTH) {
      // uložené tokeny už neplatí → smazat a přihlásit znovu
      saveTokens(null);
      if (native) throw new Error(LOGIN_NEEDED);
      return getAuth({ hassUrl, saveTokens, loadTokens });
    }
    if (err === ERR_HASS_HOST_REQUIRED) throw new Error("Chybí hass.url v konfiguraci");
    throw err;
  }
}

class RealHassClient implements HassClient {
  readonly isDemo = false;
  get hassUrl(): string {
    return this.auth.data.hassUrl.replace(/\/+$/, "");
  }
  private statusListeners = new Set<(s: ConnectionStatus) => void>();
  private conn: Connection;
  private auth: Auth;

  constructor(conn: Connection, auth: Auth) {
    this.conn = conn;
    this.auth = auth;
    conn.addEventListener("ready", () => this.emit("connected"));
    conn.addEventListener("disconnected", () => this.emit("reconnecting"));
    conn.addEventListener("reconnect-error", () => this.emit("error"));
  }

  private emit(s: ConnectionStatus) {
    this.statusListeners.forEach((cb) => cb(s));
  }

  onStatus(cb: (s: ConnectionStatus) => void) {
    this.statusListeners.add(cb);
    cb(this.conn.connected ? "connected" : "reconnecting");
    return () => {
      this.statusListeners.delete(cb);
    };
  }

  subscribeEntities(cb: (e: HassEntities) => void) {
    return subscribeEntities(this.conn, cb);
  }

  callService(domain: string, service: string, data?: object, target?: { entity_id?: string | string[] }) {
    return callService(this.conn, domain, service, data, target);
  }

  async fetchHistory(entityIds: string[], hours: number): Promise<Record<string, HistoryPoint[]>> {
    if (!entityIds.length) return {};
    const now = Date.now();
    const res = await this.conn.sendMessagePromise<RawHistoryResponse>({
      type: "history/history_during_period",
      start_time: new Date(now - hours * 3600_000).toISOString(),
      end_time: new Date(now).toISOString(),
      entity_ids: entityIds,
      minimal_response: true,
      no_attributes: true,
      significant_changes_only: false,
    });
    return parseHistoryResponse(res);
  }

  async subscribeForecast(entityId: string, cb: (f: ForecastItem[]) => void, type: ForecastType = "daily") {
    const unsub = await this.conn.subscribeMessage<{ forecast: ForecastItem[] | null }>(
      (msg) => cb(msg.forecast ?? []),
      { type: "weather/subscribe_forecast", entity_id: entityId, forecast_type: type },
    );
    return () => {
      // při výpadku spojení může odhlášení odběru selhat – nevadí
      Promise.resolve(unsub()).catch(() => {});
    };
  }

  async fetchRegistry(): Promise<HaRegistry> {
    try {
      const [areas, devices, entries] = await Promise.all([
        this.conn.sendMessagePromise<RawArea[]>({ type: "config/area_registry/list" }),
        this.conn.sendMessagePromise<RawDevice[]>({ type: "config/device_registry/list" }),
        this.conn.sendMessagePromise<RawEntityEntry[]>({ type: "config/entity_registry/list" }),
      ]);
      return buildRegistry(areas, devices, entries);
    } catch (err) {
      // bez registrů výběr entit funguje dál, jen bez řazení podle oblastí
      console.warn("Registry oblastí se nepodařilo načíst", err);
      return EMPTY_REGISTRY;
    }
  }

  async loadUserData<T>(key: string): Promise<T | null> {
    const res = await this.conn.sendMessagePromise<{ value: T | null }>({ type: "frontend/get_user_data", key });
    return res?.value ?? null;
  }

  async saveUserData(key: string, value: unknown): Promise<void> {
    await this.conn.sendMessagePromise({ type: "frontend/set_user_data", key, value });
  }

  subscribeUserData<T>(key: string, cb: (value: T | null) => void): () => void {
    let closed = false;
    let unsub: (() => void) | null = null;
    let poll: number | undefined;
    const load = () =>
      this.loadUserData<T>(key)
        .then((v) => !closed && cb(v))
        .catch(() => {});
    this.conn
      .subscribeMessage<{ value: T | null }>((msg) => !closed && cb(msg?.value ?? null), { type: "frontend/subscribe_user_data", key })
      .then((u) => {
        if (closed) Promise.resolve(u()).catch(() => {});
        else unsub = () => Promise.resolve(u()).catch(() => {});
      })
      .catch(() => {
        // HA bez frontend/subscribe_user_data → načíst hned a pak pravidelně
        if (closed) return;
        void load();
        poll = window.setInterval(load, 60_000);
      });
    return () => {
      closed = true;
      unsub?.();
      clearInterval(poll);
    };
  }

  close() {
    this.conn.close();
  }

  async logout() {
    try {
      await this.auth.revoke();
    } catch {
      /* ignorovat – tokeny smažeme i tak */
    }
    clearStoredTokens();
    this.conn.close();
  }
}

/**
 * Probíhající přihlášení. React StrictMode (dev) spouští efekt dvakrát, takže by se kód z
 * přihlášení (?auth_callback=1&code=…) vyměňoval za token dvakrát souběžně: druhá výměna
 * dostane od HA 400, smaže právě uložené tokeny a přesměruje na přihlášení znovu (smyčka).
 */
let pendingAuth: { key: string; promise: Promise<Auth> } | null = null;

function authenticateOnce(cfg: HassConnectionConfig): Promise<Auth> {
  const key = `${cfg.auth}|${cfg.url}|${cfg.token ?? ""}`;
  if (pendingAuth?.key === key) return pendingAuth.promise;
  const promise = authenticate(cfg);
  const entry = { key, promise };
  pendingAuth = entry;
  // po neúspěchu se dá zkusit znovu; po úspěchu zůstává Auth sdílený (tokeny jsou uložené)
  promise.catch(() => {
    if (pendingAuth === entry) pendingAuth = null;
  });
  return promise;
}

export async function connectHass(cfg: HassConnectionConfig): Promise<HassClient> {
  const auth = await authenticateOnce(cfg);
  try {
    return new RealHassClient(await createConnection({ auth }), auth);
  } catch (err) {
    // knihovna hlásí jen číslo chyby
    if (err === ERR_CANNOT_CONNECT) throw new Error(`Home Assistant na adrese ${cfg.url} neodpovídá.`);
    if (err === ERR_INVALID_AUTH) throw new Error("Přihlášení k Home Assistantu už neplatí, přihlaste se znovu.");
    throw err;
  }
}

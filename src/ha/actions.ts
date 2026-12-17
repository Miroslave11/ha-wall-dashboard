import type { HassEntities } from "home-assistant-js-websocket";
import type { RoomConfig, SceneConfig } from "../config/types";
import type { HassClient, MediaNode } from "./types";
import { triggerService } from "../utils/garden";
import { parseQueue, queueItems, type EnqueueMode, type MediaQueue } from "../utils/mediaBrowse";

/** Jas místnosti 0–1: nejvyšší jas ze všech jejích světel (switch = 1). */
/** Jas jednoho světla 0–1 (0 = nesvítí; switch bez jasu = 1). */
export function lightBrightness(id: string, entities: HassEntities): number {
  const e = entities[id];
  if (!e || e.state !== "on") return 0;
  const b = e.attributes.brightness;
  return typeof b === "number" ? b / 255 : 1;
}

export function roomBrightness(room: RoomConfig, entities: HassEntities): number {
  let max = 0;
  for (const id of room.lights) max = Math.max(max, lightBrightness(id, entities));
  return max;
}

/** Klepnutí na svítidlo v půdorysu: přepne jen tuto jednu entitu. */
export function toggleLight(client: HassClient, id: string, entities: HassEntities) {
  const on = entities[id]?.state === "on";
  return client.callService("homeassistant", on ? "turn_off" : "turn_on", {}, { entity_id: id });
}

/** Jas jednoho světla v procentech (1–100). Zapne ho, pokud nesvítí. */
export function setLightPercent(client: HassClient, id: string, pct: number) {
  const p = Math.min(100, Math.max(1, Math.round(pct)));
  return client.callService("light", "turn_on", { brightness_pct: p }, { entity_id: id });
}

/** Barva světla: odstín 0–360 a sytost 0–100 (HA si ji převede na xy / rgb podle možností světla). */
export function setLightColor(client: HassClient, id: string, hue: number, saturation: number) {
  const hs_color = [Math.round(((hue % 360) + 360) % 360), Math.min(100, Math.max(0, Math.round(saturation)))];
  return client.callService("light", "turn_on", { hs_color }, { entity_id: id });
}

/** Teplota bílé v kelvinech. */
export function setLightKelvin(client: HassClient, id: string, kelvin: number) {
  return client.callService("light", "turn_on", { color_temp_kelvin: Math.round(kelvin) }, { entity_id: id });
}

/** Efekt světla (z `effect_list`). */
export function setLightEffect(client: HassClient, id: string, effect: string) {
  return client.callService("light", "turn_on", { effect }, { entity_id: id });
}

/** Klepnutí na místnost: když něco svítí → zhasnout vše, jinak rozsvítit vše. */
export function toggleRoom(client: HassClient, room: RoomConfig, entities: HassEntities) {
  if (!room.lights.length) return Promise.resolve();
  const anyOn = room.lights.some((id) => entities[id]?.state === "on");
  return client.callService("homeassistant", anyOn ? "turn_off" : "turn_on", {}, { entity_id: room.lights });
}

export function allLightsOff(client: HassClient, rooms: RoomConfig[]) {
  const ids = rooms.flatMap((r) => r.lights);
  if (!ids.length) return Promise.resolve();
  return client.callService("homeassistant", "turn_off", {}, { entity_id: ids });
}

export async function activateScene(client: HassClient, scene: SceneConfig) {
  if (scene.entity) {
    // scene.* i script.* se spouští službou <doména>.turn_on
    const domain = scene.entity.startsWith("script.") ? "script" : "scene";
    await client.callService(domain, "turn_on", {}, { entity_id: scene.entity });
    return;
  }
  for (const [id, b] of Object.entries(scene.lights ?? {})) {
    if (b <= 0) await client.callService("homeassistant", "turn_off", {}, { entity_id: id });
    else if (id.startsWith("light.")) await client.callService("light", "turn_on", { brightness_pct: Math.round(b * 100) }, { entity_id: id });
    else await client.callService("homeassistant", "turn_on", {}, { entity_id: id });
  }
}

export function vacuumToggle(client: HassClient, entityId: string, state: string | undefined) {
  const busy = state === "cleaning" || state === "returning";
  return client.callService("vacuum", busy ? "return_to_base" : "start", {}, { entity_id: entityId });
}

/**
 * Úklid vybraných místností (segmentů mapy). Vysavač Xiaomi/Roborock (integrace xiaomi_miio) nemá `vacuum.clean_area`,
 * proto příkaz `app_segment_clean`; vysavač musí mít uloženou mapu rozdělenou na místnosti.
 */
export function vacuumCleanRooms(client: HassClient, entityId: string, segments: number[]) {
  return client.callService("vacuum", "send_command", { command: "app_segment_clean", params: segments }, { entity_id: entityId });
}

export function vacuumLocate(client: HassClient, entityId: string) {
  return client.callService("vacuum", "locate", {}, { entity_id: entityId });
}

export function setCoverPosition(client: HassClient, entityId: string, position: number) {
  if (position >= 100) return client.callService("cover", "open_cover", {}, { entity_id: entityId });
  if (position <= 0) return client.callService("cover", "close_cover", {}, { entity_id: entityId });
  return client.callService("cover", "set_cover_position", { position }, { entity_id: entityId });
}

/** Cílová teplota hlavice (°C). HA ji zaokrouhlí podle `target_temp_step` hlavice. */
export function setHeaterTemperature(client: HassClient, entityId: string, temperature: number) {
  return client.callService("climate", "set_temperature", { temperature }, { entity_id: entityId });
}

/** Režim hlavice: "off" | "auto" | "heat". */
export function setHeaterMode(client: HassClient, entityId: string, mode: string) {
  return client.callService("climate", "set_hvac_mode", { hvac_mode: mode }, { entity_id: entityId });
}

/** Předvolba hlavice: "schedule", "manual", "boost", "eco", "away"… */
export function setHeaterPreset(client: HassClient, entityId: string, preset: string) {
  return client.callService("climate", "set_preset_mode", { preset_mode: preset }, { entity_id: entityId });
}

/** Zapíše týdenní plán hlavice do její entity `text.*` ("06:00/22°C 08:00/22°C …"). */
export function setHeaterSchedule(client: HassClient, entityId: string, schedule: string) {
  return client.callService("text", "set_value", { value: schedule }, { entity_id: entityId });
}

/** Zalévání: zapne nebo vypne ventil zóny (switch.* / input_boolean.*). */
export function setGardenZone(client: HassClient, entityId: string, on: boolean) {
  return client.callService("homeassistant", on ? "turn_on" : "turn_off", {}, { entity_id: entityId });
}

/** Spustí entitu sekvence zalévání: button stiskne, script spustí, spínač přepne. */
export function triggerEntity(client: HassClient, entityId: string, state: string | undefined) {
  const { domain, service } = triggerService(entityId, state);
  return client.callService(domain, service, {}, { entity_id: entityId });
}

// ---------------------------------------------------------------- přehrávač (Spotify na televizi)

/** Přehrát / pozastavit podle toho, co přehrávač právě dělá. */
export function mediaPlayPause(client: HassClient, entityId: string, playing: boolean) {
  return client.callService("media_player", playing ? "media_pause" : "media_play", {}, { entity_id: entityId });
}

export function mediaNext(client: HassClient, entityId: string) {
  return client.callService("media_player", "media_next_track", {}, { entity_id: entityId });
}

export function mediaPrevious(client: HassClient, entityId: string) {
  return client.callService("media_player", "media_previous_track", {}, { entity_id: entityId });
}

/** Hlasitost 0–100 %. */
export function mediaVolume(client: HassClient, entityId: string, pct: number) {
  return client.callService("media_player", "volume_set", { volume_level: Math.min(100, Math.max(0, pct)) / 100 }, { entity_id: entityId });
}

export function mediaMute(client: HassClient, entityId: string, muted: boolean) {
  return client.callService("media_player", "volume_mute", { is_volume_muted: muted }, { entity_id: entityId });
}

/** Posun ve skladbě na `seconds`. */
export function mediaSeek(client: HassClient, entityId: string, seconds: number) {
  return client.callService("media_player", "media_seek", { seek_position: Math.max(0, Math.round(seconds)) }, { entity_id: entityId });
}

/** Spustí playlist (odkaz Spotify nebo název v Music Assistantu) na přehrávači `entityId`. */
export function mediaPlayPlaylist(client: HassClient, entityId: string, uri: string) {
  return client.callService("media_player", "play_media", { media_content_id: uri.trim(), media_content_type: "playlist" }, { entity_id: entityId });
}

/**
 * Přehraje položku z knihovny nebo hledání (skladbu, album, playlist, interpreta) na přehrávači Music Assistantu;
 * `enqueue`: play = hned, replace = hned a místo fronty, next = jako další, add = na konec fronty.
 */
export function mediaPlayItem(client: HassClient, entityId: string, item: Pick<MediaNode, "contentId" | "contentType">, enqueue: EnqueueMode) {
  return client.callService(
    "media_player",
    "play_media",
    { media_content_id: item.contentId, media_content_type: item.contentType, enqueue },
    { entity_id: entityId },
  );
}

/** Kolik skladeb fronty dopředu načíst. */
const QUEUE_AHEAD = 30;

/**
 * Fronta Music Assistantu: co hraje a co bude dál. Nejdřív stav fronty, pak seznam dalších skladeb
 * (`limit`/`offset`; starší HA ho neumí → zůstane jen další skladba). Bez fronty (nehraje přes MA) chyba.
 */
export async function mediaQueue(client: HassClient, entityId: string): Promise<MediaQueue | undefined> {
  const target = { entity_id: entityId };
  const q = parseQueue(await client.callServiceResponse("music_assistant", "get_queue", {}, target), entityId);
  if (!q || q.currentIndex === undefined || q.count <= q.currentIndex + 1) return q;
  try {
    const raw = await client.callServiceResponse("music_assistant", "get_queue", { limit: QUEUE_AHEAD, offset: q.currentIndex + 1 }, target);
    const items = queueItems(raw, entityId);
    if (items) q.upcoming = items;
  } catch {
    // starší Music Assistant bez seznamu fronty: zůstane další skladba
  }
  return q;
}

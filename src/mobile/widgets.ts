import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type { HassEntity } from "home-assistant-js-websocket";
import { onStoredTokens } from "../ha/realClient";
import type { EntityFilter } from "../utils/entityOptions";
import { isNativeApp } from "../utils/native";

/** Ikony, které umí nativní widget (WidgetRenderer.icon). */
export type WidgetIcon = "bulb" | "power" | "play" | "blinds" | "thermo" | "drop" | "window" | "battery" | "flame" | "sensor";

/**
 * Dlaždice widgetu. Widget běží mimo webovou část, proto si nese hotové popisky stavů i službu
 * a nativní část jen dosadí aktuální stav (WidgetRenderer.value).
 */
export interface WidgetItem {
  id: string;
  name: string;
  icon: WidgetIcon;
  /** Služba po klepnutí; bez ní dlaždice jen ukazuje hodnotu. */
  service?: string;
  /** Pevný text místo stavu (scéna a skript mají jako stav jen čas spuštění). */
  text?: string;
  /** České popisky stavů. */
  labels?: Record<string, string>;
  /** Stavy, při kterých je dlaždice rozsvícená. */
  active?: string[];
  /** Místo stavu ukázat atribut, s jednotkou `unit`. */
  attr?: "current_temperature";
  unit?: string;
  /** Stav je čas (ISO 8601). */
  time?: boolean;
}

export interface HomeWidget {
  id: number;
  items: WidgetItem[];
}

interface HomeWidgetsPlugin {
  list(): Promise<{ widgets: HomeWidget[]; canPin: boolean }>;
  save(o: HomeWidget): Promise<void>;
  pin(): Promise<{ asked: boolean }>;
  setAuth(o: { url?: string; clientId?: string; refreshToken?: string }): Promise<void>;
  /** Klepnutí na prázdný widget. */
  addListener(event: "open", cb: (o: { id: number }) => void): Promise<PluginListenerHandle>;
  /** Návrat do aplikace, widgetů může být jiný počet. */
  addListener(event: "changed", cb: () => void): Promise<PluginListenerHandle>;
}

/** Ukázka pro demo v prohlížeči: plocha neexistuje, widgety žijí jen do obnovení stránky. */
function demoPlugin(): HomeWidgetsPlugin {
  let widgets: HomeWidget[] = [];
  return {
    list: async () => ({ widgets, canPin: true }),
    save: async (w) => {
      widgets = widgets.map((x) => (x.id === w.id ? w : x));
    },
    pin: async () => {
      widgets = [...widgets, { id: widgets.length + 1, items: [] }];
      return { asked: true };
    },
    setAuth: async () => {},
    addListener: async () => ({ remove: async () => {} }),
  };
}

export const homeWidgets = registerPlugin<HomeWidgetsPlugin>("HomeWidgets", { web: demoPlugin });

/** Víc dlaždic by ve widgetu nebylo čitelných. */
export const MAX_WIDGET_ITEMS = 12;

export const WIDGET_FILTER: EntityFilter = {
  domains: ["light", "switch", "input_boolean", "fan", "cover", "scene", "script", "button", "input_button", "sensor", "binary_sensor", "climate", "input_number"],
};

const ON_OFF = { on: "Zapnuto", off: "Vypnuto" };
const OPEN = { on: "Otevřeno", off: "Zavřeno" };
const MOTION = { on: "Pohyb", off: "Klid" };
const ALARM = { on: "Poplach", off: "V pořádku" };
const PROBLEM = { on: "Problém", off: "V pořádku" };

const BINARY_LABELS: Record<string, Record<string, string>> = {
  door: OPEN,
  window: OPEN,
  opening: OPEN,
  garage_door: OPEN,
  motion: MOTION,
  occupancy: MOTION,
  presence: { on: "Doma", off: "Pryč" },
  moisture: { on: "Voda", off: "Sucho" },
  smoke: ALARM,
  gas: ALARM,
  carbon_monoxide: ALARM,
  safety: ALARM,
  problem: PROBLEM,
  tamper: PROBLEM,
  battery: { on: "Slabá", off: "V pořádku" },
  connectivity: { on: "Připojeno", off: "Odpojeno" },
  lock: { on: "Odemčeno", off: "Zamčeno" },
};

const COVER_LABELS = { open: "Otevřeno", closed: "Zavřeno", opening: "Otevírá se", closing: "Zavírá se" };

/** Vrata a dveře se omylem otevřít nesmí, widget je proto jen ukazuje. */
const GUARDED_COVERS = ["garage", "gate", "door"];

const SENSOR_ICONS: Record<string, WidgetIcon> = { temperature: "thermo", humidity: "drop", moisture: "drop", battery: "battery" };

/** Dlaždice pro entitu: co ukázat a co udělá klepnutí. */
export function widgetItem(id: string, e: HassEntity | undefined, name?: string): WidgetItem {
  const domain = id.split(".")[0] ?? "";
  const dc = String(e?.attributes.device_class ?? "");
  const base = { id, name: name?.trim() || String(e?.attributes.friendly_name ?? id) };
  switch (domain) {
    case "light":
      return { ...base, icon: "bulb", service: "light.toggle", labels: { on: "Svítí", off: "Zhasnuto" }, active: ["on"] };
    case "switch":
    case "input_boolean":
    case "fan":
      return { ...base, icon: "power", service: `${domain}.toggle`, labels: ON_OFF, active: ["on"] };
    case "cover":
      return {
        ...base,
        icon: "blinds",
        ...(GUARDED_COVERS.includes(dc) ? {} : { service: "cover.toggle" }),
        labels: COVER_LABELS,
        active: ["open", "opening", "closing"],
      };
    case "scene":
    case "script":
      return { ...base, icon: "play", service: `${domain}.turn_on`, text: "Spustit" };
    case "button":
    case "input_button":
      return { ...base, icon: "play", service: `${domain}.press`, text: "Spustit" };
    case "climate":
      return { ...base, icon: "flame", attr: "current_temperature", unit: "°C" };
    case "binary_sensor":
      return { ...base, icon: BINARY_LABELS[dc] === OPEN ? "window" : "sensor", labels: BINARY_LABELS[dc] ?? ON_OFF, active: ["on"] };
    default:
      return { ...base, icon: SENSOR_ICONS[dc] ?? "sensor", ...(dc === "timestamp" ? { time: true } : {}) };
  }
}

/** Přidá entitu na konec, vybranou odebere; nad MAX_WIDGET_ITEMS nic nepřidá. */
export function toggleItem(items: WidgetItem[], id: string, e: HassEntity | undefined): WidgetItem[] {
  if (items.some((i) => i.id === id)) return items.filter((i) => i.id !== id);
  return items.length >= MAX_WIDGET_ITEMS ? items : [...items, widgetItem(id, e)];
}

/** Posune dlaždici o jedno místo dopředu. */
export function moveUp(items: WidgetItem[], index: number): WidgetItem[] {
  const item = items[index];
  const before = items[index - 1];
  if (!item || !before) return items;
  return items.map((x, i) => (i === index - 1 ? item : i === index ? before : x));
}

/** Widget se k HA připojuje sám, potřebuje proto stejné přihlášení jako aplikace (i jeho změnu a odhlášení). */
export function shareLoginWithWidgets(): void {
  if (!isNativeApp()) return;
  onStoredTokens((t) => {
    const auth = t?.refresh_token && t.clientId ? { url: t.hassUrl.replace(/\/+$/, ""), clientId: t.clientId, refreshToken: t.refresh_token } : {};
    homeWidgets.setAuth(auth).catch((e) => console.error("Přihlášení pro widget", e));
  });
}

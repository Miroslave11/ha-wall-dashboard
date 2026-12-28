/**
 * Konfigurace dashboardu. Načítá se za běhu z `/config.json`
 * (nebo `/config.local.json`, pokud existuje), takže změna entit
 * nevyžaduje nový build – na Synology stačí přepsat soubor a obnovit stránku.
 */

export type AuthMode = "oauth" | "token";

export interface HassConnectionConfig {
  /** URL Home Assistantu, např. "http://192.168.1.10:8123". Prázdné = demo režim. */
  url: string;
  /**
   * "oauth"  – přihlášení přes přihlašovací stránku HA (tokeny v localStorage tabletu). Doporučeno.
   * "token"  – long-lived access token přímo v konfiguraci (jednodušší, ale méně bezpečné).
   */
  auth: AuthMode;
  token?: string;
}

export interface RoomConfig {
  /** Unikátní ID místnosti (jen pro aplikaci). */
  id: string;
  name: string;
  /** Poloha a velikost v souřadnicích půdorysu (viz floorplan.width/height). */
  x: number;
  y: number;
  w: number;
  h: number;
  /**
   * Entity světel (light.* nebo switch.*). Klepnutí na místnost nic nedělá; světla se ovládají klepnutím
   * na svá svítidla v půdorysu (`fixtures`), a když žádné nejsou, ikonou žárovky v rohu (přepne všechna).
   */
  lights: string[];
  temperature?: string;
  humidity?: string;
  /** binary_sensor pohybu – "on" = pulzující indikátor. */
  motion?: string;
  /**
   * Hlavice topení v místnosti (`climate.*`). V dlaždici se ukáže ikona topení s cílovou teplotou,
   * klepnutím se otevře ovladač hlavice (stejný jako na stránce Topení). Je-li hlavice i v `heating`,
   * převezme se odtud ventil, plán, baterie a okno.
   */
  heater?: string;
  /**
   * Poloha ikony topení (střed) v souřadnicích půdorysu, stejných jako x/y místnosti a svítidel.
   * Bez ní je ikona ve stavovém řádku místnosti (vedle procent LED pásku, podle `labelPos`).
   */
  heaterPos?: { x: number; y: number };
  /**
   * ID oblasti (area) v Home Assistantu, např. "pracovna". Nepovinné – v Nastavení podle ní
   * aplikace nabízí entity této místnosti jako první a umí je doplnit automaticky.
   */
  area?: string;
  /** Odkud v místnosti září světlo, CSS pozice "40% 30%". Ignoruje se, když jsou vyplněna `fixtures`. */
  glow?: string;
  /**
   * Kde je název místnosti spolu s teplotou a vlhkostí. Výchozí "top-left" (vlevo nahoře v dlaždici).
   * "top-right", "bottom-left", "bottom-right" a "center" jsou polohy uvnitř dlaždice (ikona žárovky
   * se přesune do protilehlého rohu, u "center" se nekreslí); "above" / "below" dá popisek
   * mimo dlaždici nad / pod místnost, takže se v ní uvolní místo.
   */
  labelPos?: LabelPos;
  /** Skryje název místnosti na půdorysu (teplota a vlhkost zůstanou). Čtečka obrazovky ho dál čte. */
  hideName?: boolean;
  /**
   * Svítidla zakreslená v půdorysu. Každé září ze své polohy podle stavu své entity
   * a klepnutím se přepne samostatně; dlouhý stisk otevře panel světla (jas, barva). Když je vyplněno,
   * zmizí ikona žárovky v rohu místnosti.
   */
  fixtures?: FixtureConfig[];
  /** Vánoční stromek v této místnosti (ikona v půdorysu, zásuvka). Nastavuje se v Nastavení → Místnosti. */
  tree?: TreeConfig;
  /** Domácí kino (televize) v této místnosti. Nastavuje se v Nastavení → Místnosti. */
  projector?: ProjectorConfig;
}

/** Poloha popisku místnosti (název + teplota + vlhkost), viz `RoomConfig.labelPos`. */
export type LabelPos = "top-left" | "top-right" | "bottom-left" | "bottom-right" | "center" | "above" | "below";

/** Svítidlo v půdorysu – žárovka (bod) nebo LED pásek (úsečka). */
export interface FixtureConfig {
  /** Entita světla (light.* nebo switch.*). Musí být uvedena i v `lights` místnosti. */
  entity: string;
  /** "bulb" = žárovka (výchozí), "strip" = LED pásek. */
  type?: "bulb" | "strip";
  /** Název pro čtečku obrazovky, např. "LED pásek nad postelí". */
  name?: string;
  /**
   * Poloha v souřadnicích půdorysu (stejných jako x/y místnosti).
   * Žárovka: střed. Pásek: levý (u svislého horní) konec osy pásku.
   */
  x: number;
  y: number;
  /** Jen pásek: délka v souřadnicích půdorysu. */
  length?: number;
  /** Jen pásek: svislý místo vodorovného. */
  vertical?: boolean;
}

/**
 * Průchod (dveře, otvor) ve zdi mezi dvěma místnostmi, viz `floorplan.passages`.
 * Svislá zeď (výchozí): `x` = poloha zdi, otvor vede od `y` o `length` dolů.
 * Vodorovná zeď (`horizontal: true`): `y` = poloha zdi, otvor vede od `x` o `length` doprava.
 * Souřadnice zdi jsou hrana místnosti (např. x = 300 mezi místnostmi 0–300 a 300–640).
 */
export interface PassageConfig {
  x: number;
  y: number;
  length: number;
  horizontal?: boolean;
}

/** Radiátorová hlavice (termostatický ventil) na stránce Topení, viz `heating`. */
export interface HeaterConfig {
  /** Název karty, např. "Ložnice". */
  name: string;
  /** Entita `climate.*` hlavice (cílová teplota, režim, předvolba). */
  entity: string;
  /** Senzor otevření ventilu v % (např. sensor.topeni_ventil_loznice_position). */
  position?: string;
  /** Entita `text.*` s týdenním plánem ve tvaru "06:00/22°C 08:00/22°C …" (např. text.topeni_ventil_pracovna_workdays_schedule). */
  schedule?: string;
  /** binary_sensor slabé baterie hlavice ("on" = vyměnit baterie). */
  battery?: string;
  /** binary_sensor otevřeného okna zjištěného hlavicí ("on" = okno otevřeno). */
  window?: string;
  /** Předvolby, které se na kartě nabízejí (z těch, které hlavice umí). Výchozí: schedule, manual, boost, eco, away. */
  presets?: string[];
}

/** Zóna zalévání na stránce Zahrádka (truhlík nebo záhon), viz `garden`. */
export interface GardenZoneConfig {
  /** Unikátní ID zóny (jen pro aplikaci). */
  id: string;
  /** Název, např. "Truhlík 1". */
  name: string;
  /** Spínač ventilu (switch.* nebo input_boolean.*): zapnuto = zalévá se. */
  entity: string;
  /** "box" = truhlík (výchozí), "bed" = záhon. Truhlíky se kreslí v řadě na štěrku, záhony za nimi. */
  type?: "box" | "bed";
  /** Spínač „zahrnout zónu do automatického zalévání“ (switch.* / input_boolean.*). Nepovinné. */
  auto?: string;
}

/** Stránka Zahrádka: zalévání truhlíků a záhonu, nákres shora. */
export interface GardenConfig {
  zones: GardenZoneConfig[];
  /** Hlavní vypínač automatického zalévání (switch.* / input_boolean.*). */
  auto?: string;
  /** Postupné zalévání všech zón: switch / input_boolean (přepne se), button (stiskne se) nebo script (spustí se). */
  sequence?: string;
  /** Popisek stavby na konci řady (např. "Udírna"). Prázdný řetězec = nekreslit. Výchozí "Budka". */
  shed?: string;
}

/** Poloha a přiblížení mapy na stránce Radar, viz `radar`. */
export interface RadarConfig {
  /** Střed mapy (zeměpisná šířka a délka), např. 50.0755, 14.4378 (Praha). */
  lat: number;
  lon: number;
  /** Počáteční přiblížení mapy, výchozí 7 (celá ČR). Radar sám má nejvyšší detail na úrovni 7, výš se jen zvětšuje. */
  zoom?: number;
  /** Popisek značky ve středu mapy, např. "Praha". Bez názvu se značka nekreslí s popiskem. */
  name?: string;
}

/**
 * Robotický vysavač. Skutečnou polohu v půdorysu dávají senzory z integrace
 * Xiaomi Cloud Map Extractor v3 (`positionEntity`, `roomsEntity`, `roomEntity`) a spárování místností
 * `roomMap`. Bez nich je tečka v půdorysu jen animace během úklidu.
 */
export interface VacuumConfig {
  entity: string;
  name?: string;
  /** Text v kartě vysavače během úklidu, např. "Obývák & kuchyň". */
  area?: string;
  /** Tečka vysavače v půdorysu (výchozí zapnuto). */
  showOnPlan?: boolean;
  /** Senzor polohy s atributy x, y v souřadnicích mapy vysavače, např. sensor.robot_vacuum_position. */
  positionEntity?: string;
  /** Senzor místností vysavače s obdélníky v atributech ("1": { x0, y0, x1, y1 }), např. sensor.robot_rooms. */
  roomsEntity?: string;
  /** Nepovinný senzor s číslem místnosti, kde vysavač je (sensor.robot_vacuum_room_id). Jinak se pozná z obdélníků. */
  roomEntity?: string;
  /**
   * Obrázek mapy vysavače (image.*, např. image.robot_live_map z Xiaomi Cloud Map Extractoru v3, má kalibraci a místnosti v atributech).
   * Okno vysavače na něm ukáže místnosti k vybrání; bez něj se použije schematický půdorys.
   */
  mapEntity?: string;
  /**
   * Číslo místnosti vysavače → id místnosti v půdorysu, např. { "2": "obyvak", "4": "loznice" }.
   * Víc čísel smí vést do jedné místnosti. Ze spárování (aspoň 3 místnosti) se pozná otočení mapy.
   */
  roomMap?: Record<string, string>;
}

/**
 * Domácí kino v půdorysu, viz `floorplan.projector`. Klíč zůstal z doby projektoru,
 * dnes se kreslí televize (obrazovka `screen`, ikona televize na `x`, `y`).
 */
export interface ProjectorConfig {
  /** Entita, která kino zapíná (switch.*, input_boolean.*…), např. "switch.zapni_kino". Stav "on" = televize běží. */
  entity: string;
  /** Název pro čtečku obrazovky, např. "Domácí kino". */
  name?: string;
  /** Poloha tlačítka (střed ikony televize) v souřadnicích půdorysu; na tuto stranu obrazovky míří záře. */
  x: number;
  y: number;
  /** Obrazovka televize (pohled shora) jako úsečka od (x1, y1) do (x2, y2) v souřadnicích půdorysu. */
  screen: { x1: number; y1: number; x2: number; y2: number };
}

/** Vánoční stromek v půdorysu, viz `floorplan.tree` (osvětlení řídí chytrá zásuvka). */
export interface TreeConfig {
  /** Entita zásuvky (switch.*, input_boolean.*…), např. "switch.zasuvka_stromek". Stav "on" = stromek svítí. */
  entity: string;
  /** Název pro čtečku obrazovky, např. "Vánoční stromek". */
  name?: string;
  /** Poloha stromku (střed ikony) v souřadnicích půdorysu. */
  x: number;
  y: number;
}

export interface SceneConfig {
  name: string;
  /** Scéna v HA (scene.*) – doporučeno. */
  entity?: string;
  /**
   * Alternativa bez scény v HA: mapa entita světla → jas 0–1 (0 = vypnout).
   * Použije se, když není vyplněno `entity`.
   */
  lights?: Record<string, number>;
}

export interface TemperatureCardConfig {
  name: string;
  entity: string;
  /** Barva grafu: "warm" (oranžová, typicky uvnitř) nebo "accent" (typicky venku). */
  color?: "warm" | "accent";
}

export type PhotoSource =
  /** Výpis adresáře z nginx (autoindex_format json) – viz nginx.conf, location /photos/. */
  | { type: "autoindex"; url: string; maxDepth?: number }
  /** Pevný seznam URL obrázků. */
  | { type: "list"; urls: string[] }
  /**
   * Album v Immichi. Prohlížeč volá Immich přes proxy v nginx (`baseUrl`, výchozí "/immich"),
   * která doplňuje API klíč – ten tedy není v konfiguraci ani v prohlížeči. Viz nginx.conf.
   */
  | { type: "immich"; albumName: string; baseUrl?: string; imageSize?: "preview" | "fullsize" };

/** Jak se ukáže fotka na výšku: "blur" = celá na rozostřeném pozadí, "pair" = dvě fotky na výšku vedle sebe, "black" = celá na černém pozadí, "crop" = ořez na celou obrazovku. */
export type PortraitMode = "blur" | "pair" | "black" | "crop";
/** Jak se ukáže fotka na šířku: "crop" = vyplní obrazovku (malý ořez), "blur" = celá na rozostřeném pozadí, "black" = celá na černém pozadí. */
export type LandscapeMode = "crop" | "blur" | "black";
/** Pohyb fotek (Ken Burns): "on" = přiblížení a posun, "subtle" = jemný, "off" = žádný. U fotek zobrazených celé je pohyb nejvýš jemný, ať se okraje neořezávají. */
export type KenBurnsMode = "on" | "subtle" | "off";

export interface PhotoFrameConfig {
  enabled: boolean;
  /** Po kolika sekundách nečinnosti se spustí fotorámeček. */
  idleSeconds: number;
  /** Jak dlouho zůstane jedna fotka. */
  slideSeconds: number;
  shuffle?: boolean;
  /** Fotky na výšku, výchozí "blur". */
  portrait?: PortraitMode;
  /** Fotky na šířku, výchozí "crop". */
  landscape?: LandscapeMode;
  /** Pohyb fotek, výchozí "on". */
  kenBurns?: KenBurnsMode;
  /** Prokládat fotky záběry z webkamer (`webcams`), výchozí ne. */
  webcams?: boolean;
  /** Jedna webkamera po kolika fotkách, výchozí 4. */
  webcamEvery?: number;
  /**
   * Po západu slunce (+ 30 min, podle `header.sun`) vynechat ve fotorámečku evropské kamery (`region` jiný než "other"),
   * protože tam je tma. Kamery mimo Evropu zůstávají. Výchozí ne.
   */
  webcamsSkipEuropeAtNight?: boolean;
  /**
   * Ukazovat jen webkamery, bez fotek (platí, jen když je zapnuto `webcams`). Přepíná se i přímo na fotorámečku
   * („Fotky + kamery“ / „Jen kamery“). Výchozí ne.
   */
  webcamsOnly?: boolean;
  source: PhotoSource;
  /**
   * Noční okno, kdy se místo fotek zobrazí černá obrazovka, např. { "from": "23:00", "to": "06:00" }.
   * Ve Fully Kiosk Browseru (se zapnutým JavaScript Interface) se displej navíc vypne.
   */
  blackout?: { from: string; to: string; screenOff?: boolean };
}

/** Místo webkamery: podle něj se ve fotorámečku ukazuje aktuální teplota (Open-Meteo). */
export interface WebcamPlace {
  /** Název místa z hledání, např. "Sněžka". */
  name?: string;
  /** Země, zobrazí se pod nadpisem, např. "Česko". */
  country?: string;
  /** Zeměpisná šířka a délka (WGS84). */
  lat: number;
  lon: number;
  /** Nadmořská výška v metrech: zpřesní teplotu na horách a zobrazí se pod nadpisem. */
  elevation?: number;
}

/** Webkamera na stránce Kamery (a volitelně ve fotorámečku), viz `webcams`. */
export interface WebcamConfig {
  /** Unikátní ID (jen pro aplikaci). */
  id: string;
  /** Název, např. "Sněžka". */
  name: string;
  /** Skupina pro filtr na stránce Kamery, např. "Česko", "Evropa", "Asie". */
  group?: string;
  /**
   * "image"   – adresa snímku (JPEG), který se v pravidelných odstupech obnovuje (`refreshSec`).
   * "youtube" – živý přenos na YouTube (ID videa nebo odkaz); v mřížce se ukáže náhled, celé video po klepnutí.
   */
  type: "image" | "youtube";
  /** image: URL snímku. youtube: ID videa (11 znaků) nebo odkaz na video. */
  url: string;
  /** Jen image: jak často se snímek obnoví, výchozí 60 s. */
  refreshSec?: number;
  /** Zařadit kameru mezi snímky fotorámečku (výchozí ano; platí, jen když je zapnuto `photoFrame.webcams`). */
  inFrame?: boolean;
  /** Kde kamera je: "europe" (výchozí; podobný čas jako u nás) nebo "other" (jiné časové pásmo, ve fotorámečku se nevynechává v noci). */
  region?: "europe" | "other";
  /** Odkud kamera je (provozovatel nebo web), zobrazí se na celé obrazovce. */
  source?: string;
  /** Kde kamera je: ve fotorámečku se pod jejím názvem ukáže aktuální teplota a počasí na tom místě. */
  place?: WebcamPlace;
}

/** Spotřebič hlídaný v upozorněních (myčka, pračka…), viz `alerts.appliances`. */
export interface ApplianceAlertConfig {
  /** Název v upozornění, např. "Myčka". */
  name: string;
  /** Entita se stavem programu, např. Provozní stav z Home Connect (sensor.…_operation_state). */
  entity: string;
  /** Stavy znamenající „hotovo“ (výchozí ["finished"]). */
  doneStates?: string[];
  /** Dvířka (binary_sensor nebo sensor se stavem open/closed); otevřená déle než 5 min = upozornění. */
  door?: string;
}

/**
 * Upozornění v horní liště (čip Upozornění). Okna a dveře jsou v `header.alerts`; slabé baterie,
 * nedostupná zařízení dashboardu a topení se hlídají samy, ostatní zdroje se zapínají vyplněním entit.
 */
export interface AlertsConfig {
  /** Slabá baterie: hlásit pod tolik % (výchozí 20). Bere všechny senzory s device_class battery. */
  batteryThreshold?: number;
  /** Baterie, které se nehlásí (např. telefony). */
  batteryExclude?: string[];
  /** Hlásit entity dashboardu nedostupné déle než tolik minut (výchozí 30, 0 = vypnuto). */
  unavailableMinutes?: number;
  /** Spotřebiče: hotový program, chyba, otevřená dvířka. */
  appliances?: ApplianceAlertConfig[];
  /** Spotřební díly vysavače: senzory zbývajícího času (s, min, h, d) nebo %. */
  vacuumConsumables?: string[];
  /** Upozornit, když dílu zbývá méně hodin (výchozí 10). */
  consumableHours?: number;
  /** NAS (integrace Synology DSM). */
  nas?: {
    /** Senzory obsazení svazků v %, např. sensor.nas_volume_1_pouzity_objem. */
    volumes?: string[];
    /** Hlásit od tolika % obsazení (výchozí 90). */
    volumeThreshold?: number;
    /** Stavové entity: binary_sensor "on" = problém, sensor mimo normal/ok/safe = problém (stav svazku, disku, zabezpečení). */
    problems?: string[];
  };
  /** Připojení k internetu: binary_sensor s device_class connectivity ("off" = výpadek), např. stav WAN routeru. */
  internet?: string;
  /** Výstrahy počasí (např. Meteoalarm): stav "on" = výstraha, text z atributů headline / event. */
  weatherWarning?: string;
  /** Upozornění z hodinové předpovědi (`weather`): déšť do 3 h, silný vítr, mráz (výchozí zapnuto). */
  forecast?: boolean;
  /** Mráz: hlásit, když v příštích 18 h klesne teplota na tuto hodnotu nebo níž (výchozí −3 °C). */
  frostBelow?: number;
  /** Silný vítr: hlásit od této rychlosti v km/h v příštích 12 h (výchozí 45). */
  windKmh?: number;
  /** Kalendáře (calendar.*): událost dnes nebo zítra (svoz odpadu, návštěva…). */
  calendars?: string[];
  /** Seznamy úkolů (todo.*): počet nesplněných položek. */
  todos?: string[];
  /** Vlastní připomínky: entita ve stavu "on" (input_boolean, binary_sensor…) s vlastním textem. */
  reminders?: Array<{ entity: string; text?: string }>;
  /**
   * Kritické poplachy (kouř, plyn, únik vody…): binary_sensor ve stavu "on". Ukážou se jako poplach
   * na celou obrazovku (v barvě), který jde zavřít jen potvrzením, a to i v noci.
   */
  critical?: string[];
  /**
   * Meze hlídání otevřeného okna: pomocníci input_number, které čte Node-RED (nebo automatizace).
   * Dashboard je jen nastavuje. Výchozí input_number.okno_pokles, okno_minuty a okno_venku_pod.
   */
  windowGuard?: { drop?: string; minutes?: string; outdoorBelow?: string };
  /** Vyskakovací okno na celou obrazovku při novém upozornění. Zavře se vždy až potvrzením uživatele (žádný časovač). */
  popup?: {
    /** Vypnout (false) vyskakování běžných upozornění; kritické poplachy se ukážou vždy. Výchozí zapnuto. */
    enabled?: boolean;
    /** Od jaké závažnosti okno vyskakuje: "danger" jen chyby, "warn" chyby i varování (výchozí), "info" všechno. */
    minSeverity?: "danger" | "warn" | "info";
  };
}

export interface DashboardConfig {
  hass: HassConnectionConfig;
  /** Vynutí demo režim se simulovanými entitami (vývoj bez HA). */
  demo?: boolean;
  /** Návrhové rozlišení – plocha se škáluje na velikost displeje. */
  stage: { width: number; height: number };
  theme: { accent: string; light: string };
  header: {
    sun?: string;
    /** Okna a dveře: stav "on" = otevřeno (upozornění s dobou otevření). */
    alerts?: string[];
  };
  /** Další zdroje upozornění v horní liště (spotřebiče, baterie, NAS, internet, počasí, připomínky). */
  alerts?: AlertsConfig;
  floorplan: {
    title: string;
    width: number;
    height: number;
    /** Kresba nábytku (src/components/FloorplanFurniture.tsx) – platí pro výchozí půdorys 640×460. */
    furniture: boolean;
    /** Volitelný podklad místo kresby nábytku – URL obrázku (PNG/SVG) ve stejných proporcích jako půdorys. */
    background?: string;
    backgroundOpacity?: number;
    rooms: RoomConfig[];
    /**
     * Domácí kino (televize) v souboru. Novější způsob je `rooms[].projector` (Nastavení → Místnosti);
     * tohle se při prvním uložení nastavení převede do místnosti, ve které leží.
     */
    projector?: ProjectorConfig;
    /** Vánoční stromek v souboru, stejně jako `projector` se převede do `rooms[].tree`. */
    tree?: TreeConfig;
    /** Průchody mezi místnostmi: zeď se v nich přeruší a otvor označí jemná čárkovaná čára. */
    passages?: PassageConfig[];
  };
  scenes: SceneConfig[];
  weather?: { entity: string; title?: string };
  temperatures: TemperatureCardConfig[];
  /** Kolik hodin historie ukazují grafy teplot. */
  historyHours: number;
  vacuum?: VacuumConfig;
  blinds?: { entity: string; name?: string };
  /** Stránka Radar: meteorologický radar RainViewer na mapě. Bez `radar` se mapa vystředí na střed ČR. */
  radar?: RadarConfig;
  /** Stránka Topení: hlavice (jedna karta na hlavici). */
  heating?: HeaterConfig[];
  /** Stránka Zahrádka: zóny zalévání (truhlíky, záhony) a automatika. */
  garden?: GardenConfig;
  /** Stránka Kamery: webkamery z internetu (hory, města, svět). */
  webcams?: WebcamConfig[];
  photoFrame: PhotoFrameConfig;
}

/**
 * Část konfigurace, kterou lze upravit přímo v aplikaci (Nastavení). Ukládá se do Home Assistantu
 * k přihlášenému uživateli (WS `frontend/set_user_data`, klíč USER_SETTINGS_KEY), v demo režimu
 * do localStorage. Při načtení přepíše odpovídající části config.json / config.local.json.
 */
/** Vlastnosti fotorámečku upravitelné v aplikaci (zdroj fotek `source` zůstává v config.json). */
export type PhotoFrameSettings = Pick<PhotoFrameConfig, "enabled" | "idleSeconds" | "slideSeconds" | "blackout" | "portrait" | "landscape" | "kenBurns" | "webcams" | "webcamEvery" | "webcamsSkipEuropeAtNight" | "webcamsOnly"> & {
  shuffle: boolean;
};

export interface UserSettings {
  version: 1;
  /** Stromek a televize jsou už v místnostech (`rooms[].tree` / `projector`), ze souboru se nepřebírají. */
  extrasInRooms?: boolean;
  /** Chybí-li (starší uložené nastavení), platí fotorámeček ze souboru. */
  photoFrame?: PhotoFrameSettings;
  rooms: RoomConfig[];
  header: DashboardConfig["header"];
  scenes: SceneConfig[];
  weather?: DashboardConfig["weather"];
  temperatures: TemperatureCardConfig[];
  vacuum?: DashboardConfig["vacuum"];
  blinds?: DashboardConfig["blinds"];
  /** Chybí-li (starší uložené nastavení), platí zahrádka ze souboru. */
  garden?: GardenConfig;
  /** Chybí-li (starší uložené nastavení), platí webkamery ze souboru. */
  webcams?: WebcamConfig[];
  /** Chybí-li (starší uložené nastavení), platí upozornění ze souboru. */
  alerts?: AlertsConfig;
}

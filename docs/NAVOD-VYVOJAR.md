# Technický návod pro vývojáře

Jak aplikace funguje uvnitř, jak ji spustit, rozšířit a vydat. Ovládání z pohledu uživatele je v
[NAVOD-UZIVATEL.md](NAVOD-UZIVATEL.md), všechny konfigurační klíče v [KONFIGURACE.md](KONFIGURACE.md),
nasazení na NAS v [deploy/synology/NAVOD.md](../deploy/synology/NAVOD.md).

> Návod odpovídá verzi **1.16.0**.

## Obsah

1. [Přehled](#přehled)
2. [Vývojové prostředí](#vývojové-prostředí)
3. [Struktura projektu](#struktura-projektu)
4. [Start aplikace a konfigurace](#start-aplikace-a-konfigurace)
5. [Komunikace s Home Assistantem](#komunikace-s-home-assistantem)
6. [Demo režim](#demo-režim)
7. [UI: plocha, styly, komponenty](#ui-plocha-styly-komponenty)
8. [Funkční moduly](#funkční-moduly)
9. [Testy](#testy)
10. [Build, Docker a nginx](#build-docker-a-nginx)
11. [Vydání a automatická aktualizace](#vydání-a-automatická-aktualizace)
12. [Bezpečnost a soukromá data](#bezpečnost-a-soukromá-data)
13. [Postup při přidání funkce](#postup-při-přidání-funkce)
14. [Údržba dokumentace](#údržba-dokumentace)

## Přehled

Samostatná single-page aplikace (ne Lovelace karta). Prohlížeč na tabletu stáhne statické soubory z nginx
na NASu a pak mluví **přímo s Home Assistantem** přes WebSocket API (knihovna `home-assistant-js-websocket`).
NAS tedy neslouží jako backend, jen jako webový server. Výjimkou je proxy pro Immich, která drží API klíč.

```
 Tablet (Fully Kiosk)                 NAS (Docker: nginx)                Home Assistant
┌──────────────────────┐   HTTP   ┌──────────────────────────┐
│ React aplikace       │◄────────►│ index.html, assets/      │
│                      │          │ config(.local).json      │
│                      │          │ version.txt, /photos/    │
│                      │          │ /immich/* ──proxy+klíč──►│──► Immich
│                      │          └──────────────────────────┘
│                      │◄═══════════ WebSocket + OAuth ═══════════════► HA :8123
│                      │──────────► internet: RainViewer, Esri, webkamery, YouTube, Open-Meteo, GitHub API (jen ruční kontrola verze)
└──────────────────────┘
```

| vrstva | technologie |
|---|---|
| UI | React 19, TypeScript (strict), žádná UI knihovna, vlastní CSS (`src/styles/global.css`) |
| build | Vite 8, výstup statické soubory v `dist/` |
| testy | Vitest + jsdom, Testing Library |
| HA | `home-assistant-js-websocket` (OAuth, WebSocket, služby) |
| mapa | Leaflet (jen stránka Radar, načítá se líně) |
| fonty | `@fontsource` lokálně (kiosk může být offline) |
| běh | nginx (`nginx:stable-alpine`) v Dockeru na Synology |

## Vývojové prostředí

Node.js podle `.nvmrc` (22).

```bash
npm install
npm run dev         # http://localhost:5173, poslouchá i v LAN (tablet: http://<IP-PC>:5173)
npm test            # Vitest
npm run typecheck   # tsc -b
npm run build       # produkční build → dist/
```

Bez `public/config.local.json` běží demo (`public/config.json` má `"demo": true`). Pro práci se skutečným HA
zkopírujte `config.example.json` do `public/config.local.json` (je v `.gitignore`), nebo zadejte adresu v
Nastavení → Připojení. Proxy na Immich čte `.env` (šablona `.env.example`).

**Před každým commitem:** `npm run typecheck && npm test && npm run build` (totéž hlídá CI).

## Struktura projektu

```
src/
  main.tsx                 vstup nástěnného dashboardu (index.html) → startApp(App)
  bootstrap.tsx            startApp: načte config → adresa HA z localStorage → validace → vykreslí aplikaci
  mobile/                  mobilní aplikace na výšku, vlastní vstup mobil.html (viz Mobilní aplikace)
  App.tsx                  Dashboard: Stage, NavRail, TopBar, stránky, PhotoFrame, idle timer, kontrola verze
  config/
    types.ts               DashboardConfig + UserSettings – jediný zdroj pravdy o konfiguraci (s JSDoc)
    loadConfig.ts          DEFAULT_CONFIG, načtení souboru, deepMerge, validateConfig
    userSettings.ts        nastavení z aplikace: extract / apply / parse
    connection.ts          adresa HA zadaná v aplikaci (localStorage), normalizace, test dostupnosti
  ha/
    types.ts               rozhraní HassClient (společné pro skutečného i demo klienta)
    realClient.ts          OAuth / long-lived token, WebSocket, historie, předpověď, registry, user data
    mockClient.ts          demo: simulace entit podle configu, reaguje na volání služeb
    HassContext.tsx        React kontext: client, entities, status, výsledná konfigurace, saveUserSettings
    actions.ts             doménová logika (světla, místnosti, scény, vysavač, žaluzie, topení)
  hooks/                   useClock, useIdle, useHistory, useForecast, useStageScale, useLongPress,
                           useRadarFrames, useWebcamSnapshot, useAppUpdate
  components/              UI, každá karta / stránka / modální okno = jedna komponenta
  utils/                   čistá logika bez DOM (formátování, grafy, barvy, topení, radar, fotky, …) + testy
  styles/global.css        celý vzhled
public/
  config.json              demo konfigurace
  photos/                  demo fotky (v Dockeru výchozí obsah /photos)
deploy/synology/           nasazení na NAS: compose s image z GHCR, aktualizace.sh, NAVOD.md
.github/workflows/         ci.yml (kontrola), release.yml (Docker image + vydání)
docs/                      KONFIGURACE.md, NAVOD-UZIVATEL.md, NAVOD-VYVOJAR.md
```

## Start aplikace a konfigurace

Konfigurace se skládá ve vrstvách, každá další přepisuje předchozí:

```
DEFAULT_CONFIG (loadConfig.ts)
  ← config.local.json, pokud existuje, jinak config.json      (deepMerge, loadConfig)
  ← adresa HA z localStorage (Nastavení → Připojení)           (applyStoredConnection, vynutí OAuth)
  → validateConfig – při chybě obrazovka „Dashboard se nespustil“
  ← UserSettings z HA (frontend/get_user_data)                  (applyUserSettings v HassProvider)
  = useConfig()
```

1. `startApp` (`bootstrap.tsx`, společný pro oba vstupy) zavolá `loadConfig()`. Soubor se stahuje při každém startu (nginx ho necachuje), takže úprava
   konfigurace na NASu = obnovit stránku.
2. `applyStoredConnection` dosadí adresu HA zadanou v aplikaci. Před přesměrováním na přihlášení
   `checkHassReachable` ověří, že HA odpovídá (jinak by kiosk uvízl na chybové stránce prohlížeče).
3. `HassProvider` vytvoří klienta a **před vykreslením dashboardu** načte `UserSettings` (s časovým limitem),
   aby na tabletu neproblikly entity ze šablony. Neplatná nebo nenačtená data → varování, platí soubor.
4. `useConfig()` vrací výslednou konfiguraci, `useHass().fileConfig` tu ze souboru (pro Nastavení).

`UserSettings` (v `config/types.ts`) je podmnožina konfigurace upravitelná v aplikaci (místnosti, horní lišta,
scény, počasí, teploty, vysavač, žaluzie, webkamery, fotorámeček). Ukládá se do HA k přihlášenému uživateli
pod klíčem `ha-wall-dashboard`. Nová volba upravitelná v aplikaci = přidat do `UserSettings`,
`extractUserSettings` / `applyUserSettings` a do formuláře v `Settings*`.

## Komunikace s Home Assistantem

### Rozhraní `HassClient` (`ha/types.ts`)

Komponenty nikdy nevolají knihovnu přímo, jen rozhraní `HassClient`. Implementují ho `realClient.ts` a
`mockClient.ts`, takže demo i skutečný provoz jdou stejnou cestou.

| metoda | HA WebSocket API |
|---|---|
| `subscribeEntities(cb)` | `subscribeEntities` – všechny stavy, průběžně |
| `onStatus(cb)` | události spojení (`connecting`, `connected`, `reconnecting`, `error`) |
| `callService(domain, service, data, target)` | `callService` |
| `fetchHistory(ids, hours)` | `history/history_during_period` (`minimal_response`, `no_attributes`) → `parseHistoryResponse` |
| `subscribeForecast(id, cb, type)` | `weather/subscribe_forecast` (`daily` / `hourly`) |
| `fetchRegistry()` | `config/area_registry/list`, `config/device_registry/list`, `config/entity_registry/list` → `buildRegistry` |
| `loadUserData` / `saveUserData` | `frontend/get_user_data` / `frontend/set_user_data` |
| `subscribeUserData(key, cb)` | `frontend/subscribe_user_data` (hned aktuální hodnota, pak změny i z jiných zařízení); starší HA bez příkazu → `get_user_data` á 1 min |
| `logout()` | smaže tokeny z localStorage |

### Přihlášení

- `hass.auth: "oauth"` (výchozí, adresa z aplikace ho vynutí): `getAuth` z knihovny, tokeny v localStorage
  (`ha-wall-dashboard:tokens`). Výměna kódu za token je chráněná proti dvojímu volání ve StrictMode
  (jinak smyčka přihlašování). HA musí mít adresu dashboardu v `http.cors_allowed_origins`.
- `hass.auth: "token"`: long-lived token z konfigurace. Jednodušší, ale nginx vydá `config.local.json` komukoli v LAN.

### Tok dat

1. `subscribeEntities` → stav `entities` v kontextu. Komponenty čtou `useEntity(id)` nebo `useHass().entities`.
2. Akce volají funkce z `ha/actions.ts`, které volají `client.callService(...)`.
3. **Žádný optimistický update.** UI se změní až z nového stavu entity. HA je jediný zdroj pravdy.
4. Výjimka: posuvníky (`LightSlider`, `HeaterDial`) drží lokální hodnotu během tažení a službu volají
   s omezenou frekvencí (asi 150 ms), resp. až po puštění.

## Demo režim

`MockHassClient` se použije, když `demo: true` nebo je prázdné `hass.url`.

- `seed()` vytvoří entity podle konfigurace (světla, čidla, počasí, topení, vysavač s mapou místností, …).
- `callService` obsluhuje služby, které aplikace volá, a mění stav entit, jako by to dělal HA.
- Historie a předpověď se generují. User data se ukládají do localStorage prohlížeče.

**Pravidlo:** každá nová funkce, která čte entitu nebo volá službu, musí mít podporu v `mockClient.ts`.
Demo je hlavní vývojový nástroj a ukázka pro nové uživatele.

## UI: plocha, styly, komponenty

- **Stage**: vše se kreslí na pevnou plochu 1280×800 (`stage` v konfiguraci) a `useStageScale` ji škáluje
  CSS transformací na displej. Rozměry v komponentách jsou tedy v pixelech návrhové plochy. Jiný poměr stran = okraje.
- **Styly** jsou jen v `global.css`, třídy BEM-like (`.room`, `.room--on`, `.room-glow`). Dynamické hodnoty přes
  CSS proměnné (`--glow-op`, `--glow-pos`). Barvy motivu `var(--accent)`, `var(--light)`, `rgba(var(--light-rgb), α)`,
  nastavuje je `App.tsx` z `theme`.
- **Sklo** = třída `.glass` (`backdrop-filter`). Je drahé: nedávat ho na animované nebo často překreslované prvky.
  `?lowpower` v URL přidá `html.low-power` a rozostření vypne.
- **Ambient**: `App.tsx` sečte jas místností (`roomBrightness`) a podle něj otepluje pozadí.
- **Přístupnost a dotyk**: cíle ≥ 44 px, ovládací prvky jsou `<button>`, bez textu s `aria-label`.
- **Dlouhý stisk**: `hooks/useLongPress` (550 ms). Klepnutí po dlouhém stisku se ignoruje.
- **Čeština**: všechny texty i komentáře česky, čísla `formatNumber` (desetinná čárka), skloňování `czPlural`.
- **Nečinnost**: `useIdle` spouští fotorámeček, v Nastavení je vypnutý.
- **Kontrola verze**: `useAppUpdate` čte `/version.txt` á 10 min a při změně stránku obnoví (ne v Nastavení).
  Ručně v Nastavení → Aplikace: verze v tabletu (`APP_VERSION`), na serveru (`/version.txt`) a poslední vydání
  z GitHub API (veřejné, bez klíče, jen po klepnutí). Stáhnout novou verzi na NAS tablet neumí (nemá přístup
  k Dockeru), to dělá `aktualizace.sh` z Plánovače úloh.

## Funkční moduly

| modul | komponenty | logika | konfigurace |
|---|---|---|---|
| Půdorys | `FloorplanCard`, `RoomTile`, `FixtureControl`, `FloorplanFurniture`, `PassageLines`, `Projector` (`TvGlow`, `TvControl`: televize domácího kina), `Tree` (`TreeControl`: vánoční stromek, `rooms[].tree`), `PositionDialog` + `PositionField` + `PlanPicker` (okno Upravit polohu: náhled půdorysu s klepnutím / tažením, přiblížení s mřížkou, šipky 1/5/20; používá ho každá poloha ikony v Nastavení → Místnosti: svítidla, LED pásky, topení), `SettingsRoomExtras` (formulář stromku a televize), `RoomClimate` | `utils/fixtures.ts` (geometrie, `newFixture` a `syncFixtureLights` pro Nastavení), `utils/passages.ts`, `utils/projector.ts`, `utils/roomExtras.ts` (stromek a televize patří místnosti, převod ze souboru `floorplan.tree` / `projector`, příznak `UserSettings.extrasInRooms`), `ha/actions.ts` | `floorplan` |
| Detail světel | `LightDetailModal`, `LightSlider` | `utils/lightColor.ts` (`lightCaps` z `supported_color_modes`), `setLight*` v `actions.ts` | `fixtures`, `lights` |
| Vysavač v půdorysu | `VacuumDot` | `utils/vacuumMap.ts` (orientace ze spárovaných místností, poloha relativně v místnosti) | `vacuum` |
| Horní lišta | `TopBar` | | `header` |
| Upozornění | `TopBar` (čip a seznam), `AlertPopup` (okno na celou obrazovku: karta / seznam / kritický poplach, bez časovače, zavře ho jen potvrzení; `hooks/useAlertPopup`: nová upozornění do okna, potvrzení v `localStorage` tabletu, zapomenou se přes `pruneDismissed`; poplach z `input_boolean` potvrzení vypne (`alarmHelper`, `turnOffAlarmHelpers`), jeho potvrzení se zapomene hned po vypnutí a při neúspěchu služby se zruší; `alerts.popup`, `alerts.critical`; `PhotoFrame` při poplachu nevypne displej), `SettingsAlerts` (Nastavení → Upozornění), `SettingsWindowGuard` (meze hlídání otevřeného okna: hned zapisuje `input_number.set_value`, mimo `UserSettings`; entity `alerts.windowGuard`, výchozí v `utils/windowGuard.ts`; vyhodnocení běží v HA) | `utils/alerts.ts`: čisté funkce po zdrojích (`openingAlerts`, `applianceAlerts`, `vacuumAlerts`, `batteryAlerts` ze všech entit s `device_class: battery`, `unavailableAlerts` z entit dashboardu `dashboardEntityIds`, `heatingAlerts`, `nasAlerts`, `internetAlerts`, `weatherAlerts` z hodinové předpovědi, `reminderAlerts` z `calendar.*` / `todo.*`, `criticalAlerts` z `alerts.critical` s příznakem `critical`; `popupEligible` a `mergePopup` pro okno), `collectAlerts` řadí podle závažnosti, `applyDelays` odloží upozornění s `delayMin`, `visibleAlerts` skryje zavřená (klíč `alertKey` = id + nadpis), `pruneDismissed` je zapomene 30 min poté, co pominou; zavřená jsou v datech uživatele HA (`ha-wall-dashboard-dismissed-alerts`, odběr `subscribeUserData`), takže zmizí na všech zařízeních stejného uživatele, a ukládají se jen při zavření a zapomenutí; vrátit zpět nejdou; `hooks/useAlerts` (přepočet každou minutu, `dismiss`) | `header.alerts`, `alerts` |
| Okno Slunce | `SunModal` (klepnutí na čip východu/západu) | `utils/sun.ts`: poloha a časy slunce algoritmem NOAA (`sunPosition`, `sunDay`, `elevationCurve`, `splitByPhase`, `yearDayLengths`, `nextSolstice`), počítá se lokálně, bez internetu; poloha domova z `zone.home` (atributy `latitude`, `longitude`), jinak střed `radar` | `header.sun` |
| Počasí | `WeatherCard`, `WeatherDetailModal` | `utils/weather.ts`, `hooks/useForecast` | `weather` |
| Grafy | `TempCard`, `HistoryModal` | `utils/history.ts`, `utils/chart.ts`, `hooks/useHistory` | `temperatures`, `historyHours` |
| Vysavač | `DevicesCard`, `VacuumRoomsModal` (výběr místností) | `vacuumToggle`, `vacuumCleanRooms` (`vacuum.send_command` + `app_segment_clean`, protože xiaomi_miio nemá `clean_area`), `vacuumLocate`; `utils/vacuumRooms.ts` (místnosti z `roomMap`), `VacuumMapPicker` (skutečná mapa z `vacuum.mapEntity`: image entita extractoru, `utils/vacuumMap.ts` → `parseVacuumImage`, `roomPixelRect`; záloha schematický půdorys; adresa obrázku z `HassClient.hassUrl`) | `vacuum` |
| Topení | `HeatingPage` (v menu `NavRail` není), `HeaterCard`, `HeaterDial`, `HeaterScheduleModal`; v půdorysu ikona `room-heat` v `RoomTile` → `HeaterModal` (karta v okně) | `utils/heating.ts` (`heaterForRoom`), `setHeater*` | `heating`, `floorplan.rooms[].heater` |
| Zahrádka | `GardenPage` (nákres shora v % plochy, panel zóny, automatika), nastavení `GardenSettings` v `SettingsOther` | `utils/garden.ts` (`gardenLayout`, `zoneState`, `zoneLabel`, `defaultZone`, `triggerService`), `setGardenZone`, `triggerEntity` | `garden` |
| Radar | `RadarPage` (líně načtená, v menu `NavRail` není), `RadarMap` (mapa + smyčka; i v záložce Radar v `WeatherDetailModal`, líně načtená) | `utils/radar.ts`, `hooks/useRadarFrames` (RainViewer) | `radar` |
| Kamery | `CamerasPage`, `WebcamTile`, `WebcamViewer` | `utils/webcams.ts`, `hooks/useWebcamSnapshot`, `utils/placeWeather.ts` (teplota na místě kamery z Open-Meteo, mezipaměť 15 min; hledání místa) | `webcams` |
| Fotorámeček | `PhotoFrame`, `WebcamCaption` (nadpis kamery s teplotou) | `utils/photos.ts` (list, autoindex, Immich), `utils/photoLayout.ts` (noc a filtr evropských kamer: `isNightAfterSunset`, `frameWebcams` v `utils/webcams.ts`); přepínač Fotky + kamery / Jen kamery ukládá `photoFrame.webcamsOnly` přes `withWebcamsOnly` (`config/userSettings.ts`) a `saveUserSettings` | `photoFrame` |
| Nastavení | `SettingsPage` (při odchodu s neuloženými změnami se `App` přes `SettingsGuard` zeptá Uložit / Zahodit / Zůstat), `SettingsRooms` (poloha ikony topení `heaterPos`; poloha místnosti jen u místnosti, která není v souboru), `SettingsOther`, `SettingsAlerts`, `SettingsWebcams` (+ `WebcamPlaceEditor`), `SettingsPhotoFrame`, `SettingsApp` (verze), `ConnectForm`, `EntityPicker`; v záložce Připojení `SettingsBackup` (záloha do souboru, nahrání, smazání s potvrzením) | `config/userSettings.ts`, `config/settingsFile.ts`, `utils/entityOptions.ts`, `utils/registry.ts` | `UserSettings` |
| Aktualizace | (`App.tsx`), `SettingsApp` (Nastavení → Aplikace) | `utils/appVersion.ts` (`APP_VERSION` z package.json přes `define` `__APP_VERSION__` ve `vite.config.ts`, `fetchServerVersion`, `fetchLatestRelease` z GitHub API `releases/latest`, `updateState`, `cleanNotes`), `hooks/useAppUpdate` | — |

### Mobilní aplikace

Druhý vstup buildu `mobil.html` (`build.rollupOptions.input` ve `vite.config.ts`), takže nástěnný dashboard její kód
ani styly nenačítá. Sdílí `HassProvider`, `ha/`, `hooks/`, `utils/` a okna z `components/`.

- `mobile/MobileApp.tsx`: kostra (hlavička, spodní lišta), obrazovky a `Sheet` (okno podle stavu navigace).
  `HomeScreen` + `RoomCard`, `DevicesScreen` (popisy stavů v `devices.ts`), `AlertsSheet`; Topení = `HeaterCard`,
  Zahrádka = `GardenPage`, Nastavení = `SettingsPage` s `mobile` (bez webkamer, fotorámečku a aktualizací), widgety = `WidgetsSheet`.
- `mobile/useMobileNav.ts` + `nav.ts`: navigace nad `history`, aby fungovalo tlačítko Zpět v Androidu. Stav okna nese
  jen ID entit a místností, ne objekty z configu. Odchod z Nastavení s neuloženými změnami se zadrží.
- `mobile/mobile.css`: vše pod `.m-app`; `.chart-backdrop` a `.picker-backdrop` jsou `fixed` a vysouvají se zespodu.
  Karty tu nemají `backdrop-filter` (výkon; navíc by se staly kotvou pro `fixed` okna uvnitř).
- `useAlertPopup` běží v tichém režimu: vyskočí jen kritický poplach.
- Laděno na šířku 406 px.

### Aplikace pro Android (APK)

Capacitor 9, projekt v `android/`, nastavení v `capacitor.config.json`. Potřebuje Node 24, JDK 21 a Android SDK 37.

```bash
npm run build:mobile   # webová část → dist-mobile/ (jen mobil.html a demo config.json)
npm run android:apk    # + cap sync + gradlew assembleRelease → android/app/build/outputs/apk/release/
```

- **Žádná soukromá data v APK**: režim `android` ve `vite.config.ts` vypíná `public/`, `scripts/build-mobile.mjs`
  doplní jen demo `config.json` a na nečekaném souboru skončí chybou. Adresa HA se zadává až v telefonu.
- **Verze** se bere z `package.json` (`versionCode` = 1.14.2 → 11402).
- **Podpis**: `android/keystore.properties` (`storeFile`, `storePassword`, `keyAlias`; mimo git) nebo proměnné
  `ANDROID_KEYSTORE_FILE`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (výchozí `ha-dashboard`).
  **Klíč se nesmí ztratit ani změnit**: aktualizaci s jiným podpisem Android odmítne a aplikace by se musela odinstalovat.
- **Chyba `PKIX path building failed`** při stahování: antivirus kontroluje HTTPS svým certifikátem, který zná Windows, ale
  ne Java. Před sestavením nastavte `JAVA_TOOL_OPTIONS=-Djavax.net.ssl.trustStoreType=Windows-ROOT`.
- **Vydání**: úloha `apk` v `release.yml` po sestavení image připojí k vydání `ha-dashboard.apk`. Klíč čte z tajných
  hodnot repozitáře `ANDROID_KEYSTORE_BASE64` a `ANDROID_KEYSTORE_PASSWORD`; bez nich se přeskočí.

Přihlášení do HA (OAuth) v aplikaci:

- Aplikace běží na `https://localhost`, HA tedy musí být na `https` (Tailscale Serve). `/auth/token` povoluje CORS každé
  adrese, `cors_allowed_origins` se kvůli aplikaci nemění.
- `HaLoginPlugin` pustí do WebView jen `https://…/auth/authorize` s návratem do aplikace, jinak by Capacitor stránku
  otevřel v prohlížeči. Nepoužívat `server.allowNavigation`: stránka HA by dostala přístup k nativním funkcím.
  Po návratu smaže historii WebView, aby Zpět nevedlo na přihlašovací stránku.
- `ha/realClient.ts`: aplikace (`utils/native.ts`) přesměruje na přihlášení jen po `requestLogin()` z `ConnectForm`. Bez
  toho by Zpět z přihlašovací stránky vedlo zase na ni.
- Tlačítko Zpět obsluhuje `MainActivity` (`WebView.goBack()`), Capacitor sám ho neřeší.

Widgety na ploše (jeden typ widgetu, obsah podle ID widgetu, žádná konfigurační aktivita):

| část | úloha |
|---|---|
| `src/mobile/widgets.ts` | `widgetItem`: z entity udělá dlaždici (ikona, služba, české popisky stavů), nativní část jen dosadí stav. Nový druh entity = přidat sem a do `WIDGET_FILTER`. Ikony musí znát i `WidgetRenderer.icon`. V prohlížeči běží ukázka `demoPlugin`. |
| `src/mobile/WidgetsSheet.tsx` | výběr obsahu, vstup v Nastavení → Připojení |
| `WidgetPlugin` | most k webu (`HomeWidgets`): seznam, uložení, přidání na plochu, přihlášení, událost `open` po klepnutí na prázdný widget |
| `DashboardWidget` | `AppWidgetProvider`; klepnutí jde přes `goAsync` s limitem 9 s |
| `WidgetSync`, `WidgetJob` | načtení stavů, volání služby; `JobScheduler` á 15 min (kratší interval Android nedovolí) |
| `HaApi` | REST API HA (`/api/states/<id>`, `/api/services/…`), jen `https`, bez přesměrování |
| `WidgetStore` | `SharedPreferences`: dlaždice, přihlášení, poslední stavy |
| `WidgetRenderer`, `WidgetFormat` | `RemoteViews` a výpočty bez Androidu (test `WidgetFormatTest`: `node scripts/gradle.mjs testDebugUnitTest`) |

Widget běží bez WebView, proto mu `shareLoginWithWidgets` předává obnovovací token z přihlášení (`onStoredTokens`
v `ha/realClient.ts`), i po změně a odhlášení. Když HA token odmítne, widget to dál nezkouší, dokud se aplikace
neotevře. Kryty typu `garage`, `gate` a `door` záměrně nemají službu.

Automatická aktualizace (`android/app/src/main/java/…`):

| třída | úloha |
|---|---|
| `Updater` | `releases/latest` z GitHub API → stažení `ha-dashboard.apk` → kontrola SHA-256 (`digest`), balíčku a verze → `PackageInstaller` |
| `UpdateJob` | `JobScheduler` á 6 h na neúčtované síti, přežije restart |
| `UpdateReceiver` | výsledek tiché instalace; když neprojde nebo chce potvrzení, nastaví `needsUser` → tlačítko Nainstalovat otevře APK v systémovém instalátoru (`openInstaller`, `FileProvider`), protože potvrzení relace na HyperOS tiše končí |
| `AppUpdaterPlugin` | most k webu: `src/mobile/appUpdate.ts`, `AppUpdates.tsx` |
| `MainActivity` | kontrola při otevření, instalace po opuštění aplikace |

Tichá instalace (`USER_ACTION_NOT_REQUIRED`) funguje od Androidu 12, když aplikace aktualizuje sama sebe, má povolenou
instalaci neznámých aplikací a dost nový `targetSdk`. Tato hranice s verzemi Androidu roste, proto `targetSdk` zvyšovat.

Stránky Vysavač a Žaluzie jsou zatím `PlaceholderPage` (Vysavač není v menu).

### Zdroje fotek

- `list`: pevný seznam URL (demo).
- `autoindex`: nginx vrací výpis `/photos/` jako JSON (`autoindex_format json`), aplikace prochází podsložky
  do `maxDepth` a přeskakuje `@eaDir`.
- `immich`: prohlížeč volá `/immich/api/...`, nginx propouští jen čtení alb, náhledů a vyhledávání a doplní
  hlavičku `x-api-key`. Ve vývoji totéž dělá proxy ve `vite.config.ts`.

## Testy

- Soubory `*.test.ts` vedle testovaného souboru, prostředí jsdom.
- Logiku, kterou jde testovat bez DOM, dávejte do `utils/` nebo `ha/actions.ts` a pokryjte testem.
- `mockClient.test.ts` hlídá, že demo reaguje na služby. `loadConfig.test.ts` hlídá validaci a výchozí hodnoty.

## Build, Docker a nginx

**Dockerfile** (multi-stage):

1. `node:22-alpine` na `$BUILDPLATFORM`: `npm ci`, `npm run build`, zapíše `APP_VERSION` do `dist/version.txt`.
   Statický výstup je stejný pro všechny CPU, proto se build neemuluje.
2. `nginx:stable-alpine`: `nginx.conf` jako šablona (`/etc/nginx/templates`, envsubst dosadí `IMMICH_URL`
   a `IMMICH_API_KEY` při startu), `dist/` do `/usr/share/nginx/html`, demo fotky do `/photos`.

**nginx.conf**: SPA fallback na `index.html`; `config(.local).json` a `version.txt` s `no-store`; `/assets/`
cachované napořád (hash v názvu); `/photos/` s JSON výpisem; `/immich/` proxy jen pro vybrané GET/POST cesty.

Soubory na NASu (`deploy/synology/docker-compose.yml`) se připojují jako volume: `config.local.json` do kořene
webu, složka fotek `PHOTOS_DIR` na `/photos`. Bez `PHOTOS_DIR` se na `/photos` připojí pojmenovaný svazek
`photos` (Synology Docker chybějící složku pro bind mount sám nevytvoří a kontejner by nenastartoval).
Proměnné z `.env`: `DASHBOARD_PORT`, `DASHBOARD_TAG`, `PHOTOS_DIR`, `IMMICH_URL`, `IMMICH_API_KEY`. Kořenový `docker-compose.yml` sestavuje image ze zdrojáků (bez aktualizací).

## Vydání a automatická aktualizace

```
npm version minor && git push --follow-tags
        │
        ▼
.github/workflows/release.yml (tag vX.Y.Z)
  typecheck + testy → buildx linux/amd64 + linux/arm64 → ghcr.io/miroslave11/ha-wall-dashboard:X.Y.Z a :latest
  → kontrola image (start, /version.txt, index, config.json) → zip deploy/synology k vydání na GitHubu
        │
        ▼
NAS: Plánovač úloh DSM → deploy/synology/aktualizace.sh
  docker compose pull → při novém image up -d + image prune, zápis do aktualizace.log
        │
        ▼
Tablet: useAppUpdate (á 10 min /version.txt) → location.reload()
```

- `ci.yml` spouští typecheck, testy a build na každý push do `main` a na pull requesty.
- Verze: `package.json` (sémantické verzování). Opravy `npm version patch`, nové funkce `minor`,
  nekompatibilní změny konfigurace `major`.
- Ruční spuštění `release.yml` (workflow_dispatch) vytvoří jen testovací tag `dev-<sha>`, `:latest` nemění.
- Návrat ke starší verzi na NASu: `DASHBOARD_TAG=X.Y.Z` v `.env`.
- Při změně formátu konfigurace musí nová verze umět načíst i starý `config.local.json` a uložené
  `UserSettings` (NAS se aktualizuje sám, konfiguraci nikdo nepřepíše).

## Bezpečnost a soukromá data

- Repozitář je **veřejný**. Do gitu nepatří: `config.local.json`, `.env`, skutečné IP adresy, místa, jména,
  entity z konkrétního domu, tokeny. V příkladech používejte `192.168.1.10`, Prahu a obecné entity.
- Chráněno v `.gitignore` a `.dockerignore`: `config.local.json`, `.env`, `nas-balicek/`, nástroje s tokeny.
- Tokeny HA jsou jen v localStorage tabletu. API klíč Immiche jen v `.env` na NASu (nginx ho doplňuje),
  nikdy v konfiguraci ani v prohlížeči.
- Dashboard nemá vlastní přihlášení. Kdo vidí NAS v LAN, otevře stránku, ale bez přihlášení do HA nic neovládá
  (pokud se nepoužívá `auth: "token"`).

## Postup při přidání funkce

1. Konfigurace: typ v `config/types.ts` (s JSDoc), výchozí hodnota v `DEFAULT_CONFIG`, kontrola v `validateConfig`,
   popis v `docs/KONFIGURACE.md`, ukázka v `public/config.json` i `config.example.json`.
2. Entity ID nikdy natvrdo v komponentách, vždy z konfigurace.
3. Logika do `utils/` nebo `ha/actions.ts` + test.
4. Podpora v `mockClient.ts` (seed entit a obsluha služeb).
5. Komponenta a styly v `global.css`.
6. Volba upravitelná v aplikaci: `UserSettings` + `extract/applyUserSettings` + formulář.
7. Aktualizovat dokumentaci (viz níže).
8. `npm run typecheck && npm test && npm run build`, ověřit v demu.

## Údržba dokumentace

Návody se mění společně s kódem, ve stejném commitu:

| změna | upravit |
|---|---|
| cokoli, co uživatel vidí nebo ovládá | `docs/NAVOD-UZIVATEL.md` |
| architektura, nový modul, API, build, nasazení | `docs/NAVOD-VYVOJAR.md` |
| nový nebo změněný konfigurační klíč | `docs/KONFIGURACE.md` |
| nasazení na NAS | `deploy/synology/NAVOD.md` |
| přehled funkcí | `README.md`, `CLAUDE.md` |
| nové vydání | číslo verze v hlavičce obou návodů |

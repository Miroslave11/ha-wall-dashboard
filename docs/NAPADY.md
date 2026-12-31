# Nápady na rozšíření

Zásobník nápadů z brainstormingu (prosinec 2026), inspirovaný podobnými projekty. Nejde o závazný plán;
seřazený backlog je v [CLAUDE.md](../CLAUDE.md). Repozitář je veřejný: nepsat sem skutečné entity ani
vybavení domu.

- ⭐ = velký přínos
- **Pracnost:** S = malá úprava, M = nová karta nebo okno, L = větší celek
- Cizí integrace nejsou vyzkoušené. Před použitím ověřit, že jsou udržované a fungují s aktuální verzí HA.

## Čím začít

1. Monitor a probuzení pohybem (1 + 3)
2. Domácí kamery s vyskočením (6 + 7)
3. Nákupní seznam (12)
4. Pračka a spotřeba (25 + 26)

## Počítač s Windows

| č. | nápad | pracnost | popis |
|---|---|---|---|
| 1 | ⭐ Vypínání monitoru v noci a při odchodu | M | Dashboard umí displej vypnout jen přes Fully Kiosk (Android), na Windows zůstává černá obrazovka. [HA WinKiosk](https://community.home-assistant.io/t/ha-winkiosk-windows-webpage-kiosk-app-with-mqtt-and-gestures/999208) dá do HA tlačítka pro uspání a probuzení monitoru. |
| 2 | Jas podle denní doby | S–M | Přes WinKiosk, nebo jen tmavá vrstva v aplikaci. |
| 3 | ⭐ Probuzení pohybem | S | Fotorámeček se zavře, když pohybové čidlo přejde do `on`. |
| 4 | Hlasitost, restart a stav počítače z HA | S | Přes [HASS.Agent](https://github.com/hass-agent/HASS.Agent). |
| 5 | Zvuky upozornění | S | Jemný tón u běžných, siréna u kritických. |

## Kamery a bezpečnost

| č. | nápad | pracnost | popis |
|---|---|---|---|
| 6 | ⭐ Domácí kamery na stránce Kamery | M | Kamery z HA (`camera.*`) vedle webkamer z internetu. |
| 7 | ⭐ Vyskočení kamery při osobě | M | Podobně jako [karta pro Frigate](https://github.com/dermotduffy/frigate-hass-card). Musí se ukázat i nad fotorámečkem. |
| 8 | Poslední zachycené snímky | S | Entity `image.*` z pohybu a detekce osob. |
| 9 | Ovládání alarmu s PINem | M | `alarm_control_panel.*` |
| 10 | Kontrola před odchodem | M | Jedna obrazovka: světla, okna, topení, alarm a tlačítko „Odcházím“. |
| 11 | Simulace přítomnosti o dovolené | M | Náhodné rozsvěcení, logika v HA. |

## Rodina a plánování

| č. | nápad | pracnost | popis |
|---|---|---|---|
| 12 | ⭐ Nákupní seznam | M | Přidávání a odškrtávání dotykem (`todo.*`). Dnes se ukazuje jen počet položek v upozorněních. |
| 13 | ⭐ Rodinný kalendář | L | Týden a měsíc, barva pro každého člena rodiny (`calendar.*`). |
| 14 | Kdo je doma | S | Avatary v horní liště (`person.*`). |
| 15 | Domácí práce s odměnami | L | Série a žebříček jako v projektu [Beacon](https://github.com/asachs01/beacon). |
| 16 | Jídelníček | M | Týdenní plán, suroviny rovnou do nákupu, viz [Kinboard](https://github.com/svenger87/kinboard). |
| 17 | Odpočty | S | Dovolená, Vánoce, narozeniny, svátek dne. |
| 18 | Vzkazy na zeď | M | Napsané prstem nebo poslané z telefonu. |
| 19 | Kuchyňské minutky | S | Několik najednou, velký odpočet. |

## Hudba a hlas

| č. | nápad | pracnost | popis |
|---|---|---|---|
| 20 | ⭐ Karta přehrávače | M | Co hraje, obal, hlasitost, výběr místnosti (`media_player.*`). |
| 21 | Obal alba ve fotorámečku | S | Když hraje hudba, nahradí fotky. |
| 22 | Ovladač televize | M | Vypínač, hlasitost, aplikace. |
| 23 | Hlasové ovládání | L | [Voice Satellite](https://community.home-assistant.io/t/voice-satellite-turn-any-tablet-phone-or-browser-into-a-private-alexa-google-home-siri-for-home-assistant/1008350) udělá z prohlížeče hlasového asistenta. Mikrofon prohlížeč povolí jen přes HTTPS. |
| 24 | Domácí rozhlas | S | Napsanou větu přečtou reproduktory (TTS). |

## Energie a spotřebiče

| č. | nápad | pracnost | popis |
|---|---|---|---|
| 25 | ⭐ Karta spotřeby | M | Měřené zásuvky: teď, dnes, měsíc a cena v Kč. |
| 26 | ⭐ Pračka podle příkonu | S | Kdy pere a kdy skončila, i bez chytré pračky. |
| 27 | Nízký tarif HDO | M | Kdy začne a skončí, integrace pro [ČEZ](https://github.com/zigul/HomeAssistant-CEZdistribuce) nebo [EG.D](https://github.com/rattkin/HomeAssistant-EGDdistribuce). |
| 28 | Spotové ceny | M | Graf a nejlevnější hodiny, jen se spotovým tarifem ([integrace](https://github.com/rnovacek/homeassistant_cz_energy_spot_prices)). |

## Půdorys, počasí a prostředí

| č. | nápad | pracnost | popis |
|---|---|---|---|
| 29 | ⭐ Teplotní mapa půdorysu | M | Místnosti obarvené podle teploty nebo vlhkosti, jako [NeonPlan 3D](https://community.home-assistant.io/t/neonplan-3d-draw-your-home-in-home-assistant-and-control-it-in-a-live-3d-floor-plan-free-hacs-online-demo/1027224). |
| 30 | Stopa pohybu | S | Místnost po odchodu pomalu dohasíná. |
| 31 | Přehrání dne | L | Posuvník času ukáže, kde se svítilo a kde byl pohyb. |
| 32 | ⭐ Pyl a kvalita ovzduší | S–M | [Open-Meteo](https://open-meteo.com/en/docs/air-quality-api) dává předpověď pylu i PM2,5; službu už používáme pro webkamery. |
| 33 | Riziko plísní a rada k větrání | S | Výpočet z vnitřní a venkovní teploty a vlhkosti. |
| 34 | Odjezdy MHD | M | Pro Prahu existuje [integrace PID](https://relatedrepos.com/gh/dvejsada/PID_integration). |

## Fotky a provoz

| č. | nápad | pracnost | popis |
|---|---|---|---|
| 35 | ⭐ „Před lety v tento den“ | M | Vzpomínky z Immiche s rokem a místem ([API](https://deepwiki.com/immich-app/immich/7.5-api-endpoints)). |
| 36 | Stránka Stav domu | M | Čekající aktualizace, NAS, baterie a výpadky na jednom místě. |

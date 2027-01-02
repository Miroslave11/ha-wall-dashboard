# Návod k použití

Tento návod popisuje, jak dashboard ovládat na tabletu a jak ho nastavit. Instalace na NAS je v
[deploy/synology/NAVOD.md](../deploy/synology/NAVOD.md), technický popis pro programátory v
[NAVOD-VYVOJAR.md](NAVOD-VYVOJAR.md).

> Návod odpovídá verzi **1.16.0**. Nasazená verze je vidět na adrese `http://<IP-NASu>:8099/version.txt`.

## Obsah

1. [Co dashboard umí](#co-dashboard-umí)
2. [První spuštění](#první-spuštění)
3. [Rozložení obrazovky](#rozložení-obrazovky)
4. [Stránka Domů](#stránka-domů)
5. [Topení](#topení)
6. [Zahrádka](#zahrádka)
7. [Radar](#radar)
8. [Kamery](#kamery)
9. [Fotorámeček](#fotorámeček)
10. [Nastavení](#nastavení)
11. [Mobilní aplikace](#mobilní-aplikace)
12. [Aktualizace](#aktualizace)
13. [Řešení potíží](#řešení-potíží)

## Co dashboard umí

Dashboard je ovládací panel domu na tabletu na zdi. Bere data z Home Assistantu (HA) a posílá do něj povely.
Všechno, co na dashboardu vidíte, je aktuální stav z HA. Když něco přepnete, změna se ukáže, až ji HA potvrdí
(obvykle hned).

- Půdorys bytu se světly, teplotou, vlhkostí a pohybem v místnostech.
- Ovládání světel včetně jasu, barvy a efektů.
- Počasí, předpověď a grafy teplot.
- Vysavač, topení, zalévání zahrádky, srážkový radar a webkamery (stránka Žaluzie se připravuje).
- Fotorámeček: když na tablet nikdo nesahá, ukazuje fotky (a webkamery s aktuální teplotou) s hodinami a počasím.

## První spuštění

Při prvním otevření běží **demo** se smyšlenými světly a čidly (u půdorysu je nápis DEMO).
Demo se dá volně proklikat, nic se tím v domě nezmění.

Připojení ke skutečnému Home Assistantu:

1. Správce HA musí povolit adresu dashboardu (CORS, viz [návod pro NAS](../deploy/synology/NAVOD.md#2-povolit-dashboard-v-home-assistantu-cors)).
2. **Nastavení → Připojení** → zadejte adresu HA, např. `http://192.168.1.10:8123` → **Připojit a přihlásit**.
3. Tablet se přesměruje na přihlašovací stránku HA. Přihlaste se. Doporučujeme v HA založit zvláštního uživatele
   bez práv správce, např. „Tablet“.
4. Po přihlášení se vrátíte na dashboard. Přihlášení si tablet pamatuje a samo se obnovuje.
5. V **Nastavení → Místnosti** a **Ostatní entity** vyberte svoje světla a čidla a dejte **Uložit**.

## Rozložení obrazovky

```
┌──────┬───────────────────────────────────────────────┐
│ Menu │ Horní lišta: hodiny, slunce, upozornění, …     │
│      ├──────────────────────────────┬────────────────┤
│ Domů │                              │ Počasí         │
│ …    │   Půdorys                    │ Teploty        │
│      │                              │ Vysavač        │
│ Nast.│                              │                │
└──────┴──────────────────────────────┴────────────────┘
```

**Menu vlevo:** Domů, Zahrádka, Žaluzie, Kamery, Rámeček (spustí fotorámeček hned)
a dole Nastavení. Stránka Žaluzie se teprve připravuje. Vysavač se ovládá z karty na stránce Domů,
radar je v detailu počasí a topení ikonou plamínku v místnosti.

**Horní lišta:**

| údaj | význam |
|---|---|
| Hodiny a datum | |
| Východ / západ slunce | ukazuje nejbližší z nich. Klepnutím se otevře okno **Slunce**: dráha slunce po obloze dnes (svítící tečka = kde je slunce právě teď, barvy = den, zlatá hodinka, soumraky, noc), časy svítání, východu, poledne, západu a soumraku a pod tím délka dne během roku (dnešek, změna proti včerejšku, kdy bude slunovrat). Zavírá se křížkem, klepnutím vedle okna nebo klávesou Esc |
| Upozornění | počet věcí, které chtějí pozornost (viz níže). Barva podle nejvážnějšího: červená = výpadek internetu, porucha; oranžová = otevřené okno, slabá baterie, nedostupné zařízení; modrá = informace (hotová myčka, připomínky, počasí). Klepnutím se ukáže seznam s podrobnostmi, zavře se klepnutím vedle nebo sám po 20 s. Křížkem u položky se jednotlivé upozornění zavře: zmizí ze seznamu i z počtu, dokud trvá, a to na všech zařízeních přihlášených stejným uživatelem HA (tablet, telefon, počítač). Zpět ho vrátit nejde. Když pomine (aspoň na půl hodiny) a později nastane znovu, ukáže se zase. „Vše v pořádku“ = nic se neděje (nebo je vše zavřené) |
| Home Assistant – Odpojeno | spojení s HA vypadlo. Dashboard se připojí sám, jakmile je HA zase dostupný |

**Nové upozornění na celou obrazovku:** když přijde nové varování nebo chyba, ukáže se okno přes celou obrazovku.
Jedno upozornění je karta s tlačítkem **Rozumím**, víc najednou seznam. **Kritický poplach** (kouř, plyn, únik vody)
je celá obrazovka v červené barvě s tlačítkem **Potvrdit** a vyskočí i v noci. Okno nemá časovač a nezavře se
klepnutím mimo: vždy ho zavřete potvrzením. Kritickým poplachem může být i **pomocník** (přepínač v Home
Assistantu), který zapne vaše automatizace, například při otevřeném okně v zimě: **Potvrdit** ho zároveň vypne
a při dalším zapnutí poplach vyskočí znovu. Potvrzené upozornění znovu nevyskočí, dokud nepomine a nenastane
znovu; v čipu nahoře zůstává dál. V Nastavení a v noční černé obrazovce se běžná upozornění zadrží do návratu.
Co a od jaké závažnosti vyskakuje, se nastavuje v Nastavení → Upozornění.

**Hlídání otevřeného okna.** V Nastavení → Upozornění → *Hlídání otevřeného okna* nastavíte tlačítky − a +,
o kolik stupňů musí teplota spadnout, během kolika minut a pod jakou venkovní teplotou se hlídá. Změna platí hned
(bez tlačítka Uložit) a pro všechny tablety. Samotné hlídání běží v Home Assistantu (Node-RED), takže funguje
i s vypnutým tabletem. Potřebuje tři pomocníky typu Číslo (Nastavení HA → Zařízení a služby → Pomocníci):

| Název | Rozsah | Krok |
|---|---|---|
| Okno pokles | 0,5 až 10 | 0,5 |
| Okno minuty | 5 až 30 | 1 |
| Okno venku pod | −10 až 25 | 1 |

Nový pomocník začíná na nejnižší hodnotě, proto po vytvoření nastavte hodnoty v dashboardu (výchozí: pokles 2 °C, během 15 min, venku pod 12 °C).

**Co se v Upozorněních hlásí** (co z toho se hlídá, se nastavuje v Nastavení → Upozornění):

- **Otevřená okna a dveře**, i s tím, jak dlouho jsou otevřené.
- **Spotřebiče**: myčka (pračka…) dokončila program, hlásí chybu, nebo má dvířka otevřená déle než 5 minut.
- **Vysavač**: porucha, filtr nebo kartáče je potřeba vyměnit či vyčistit.
- **Slabé baterie** všech čidel v Home Assistantu (pod 20 %, nastavitelné). Víc baterií najednou se ukáže jako jedna položka se seznamem.
- **Nedostupná zařízení**, která dashboard používá a která nejsou dostupná déle než 30 minut.
- **Topení**: slabá baterie v hlavici, nebo místnost nejde vytopit (hodinu je o 3 °C a víc chladněji, než je nastaveno).
- **NAS**: dochází místo na disku, problém se svazkem, disky nebo zabezpečením.
- **Výpadek internetu** (od kdy).
- **Počasí**: výstraha, déšť nebo sníh do 3 hodin, silný vítr, mráz.
- **Připomínky**: dnešní a zítřejší události z kalendáře (např. svoz odpadu), počet položek v nákupním seznamu, vlastní připomínky.

## Stránka Domů

### Půdorys a světla

- **Klepnutí na svítidlo** (kroužek, LED pásek) ho zapne nebo vypne.
- **Dlouhý stisk na svítidlo** (podržet asi půl vteřiny) otevře panel světel místnosti.
- U místnosti bez nakreslených svítidel je v rohu **ikona žárovky**. Klepnutí přepne všechna světla
  místnosti najednou, dlouhý stisk otevře panel světel.
- Klepnutí na samotnou místnost nedělá nic. Je to záměr, aby se světla nepřepínala omylem.
- Místnost, ve které svítí světla, se rozzáří. Čím víc světel svítí, tím teplejší je pozadí celé obrazovky.
- **Pohyb**: v místnosti s pohybovým čidlem se při pohybu ukáže značka „Pohyb“.
- **Teplota a vlhkost** v místnosti: klepnutím se otevře graf historie.
- **Topení**: místnost s hlavicí má dole kruh s plamínkem a pod ním nastavenou teplotu (když hlavice
  právě topí, kruh se oranžově orámuje, plamínek pulzuje; „Vyp.“ = hlavice vypnutá). Klepnutím se otevře ovladač hlavice (viz [Topení](#topení)). Hlavice se
  místnosti přiřazuje v Nastavení → Místnosti → Topení, tam jde ikonu i přesunout (Poloha ikony topení).
- **Vánoční stromek**: klepnutím na ikonu stromku se zapne nebo vypne jeho osvětlení (chytrá zásuvka).
  Rozsvícený stromek září a blikají na něm barevná světýlka. Zásuvku a polohu ikony nastavíte v Nastavení →
  Místnosti → (místnost) → Vánoční stromek, polohu tlačítkem **Upravit polohu** (viz [Místnosti](#místnosti)).
- **Domácí kino**: klepnutím na ikonu televize se zapne nebo vypne. Entitu, ikonu a obrazovku televize nastavíte stejně v Nastavení → Místnosti → Domácí kino (tlačítko **Upravit polohu**).
  a světlo mění barvu a jas jako při sledování filmu.
- **Vysavač**: při úklidu se po půdorysu pohybuje tečka. Se senzory polohy ukazuje, ve které části
  místnosti vysavač je. Bez nich je to jen animace.

### Panel světel místnosti

Nahoře je seznam světel místnosti, u každého vypínač. Pod ním se ukazuje jen to, co vybrané světlo umí:

- **Jas** – posuvník.
- **Rychlé barvy** – předvolené barvy jedním klepnutím.
- **Barva** – odstín a sytost.
- **Teplota bílé** – od teplé po studenou bílou.
- **Efekty** – např. blikání nebo duha, pokud je světlo podporuje.

Světlo, které umí jen zapnout a vypnout, ukáže větu „Toto světlo se dá jen zapnout a vypnout“.
Panel zavřete křížkem nebo klepnutím mimo něj.

### Pravý sloupec

- **Počasí**: teplota a předpověď na 5 dní. Klepnutím se otevře podrobná předpověď **po dnech** (rozpětí teplot,
  srážky, vítr) nebo **po hodinách**. Hodinovou předpověď neumí každá služba počasí. Třetí záložka **Radar**
  ukáže srážkový radar se smyčkou za poslední ~2 hodiny (potřebuje internet).
- **Teploty** (např. Obývák a Venku): aktuální hodnota a křivka za posledních 24 hodin. Klepnutím se otevře
  graf s výběrem **6 h / 24 h / 7 dní** a s minimem, maximem a průměrem.
- **Vysavač**: stav (Uklízí, V doku, …) a tlačítko **Uklidit** / **Do doku**. Klepnutím na název vysavače se otevře okno s
  mapou a místnostmi: klepnutím na místnost na mapě vyberte jednu nebo víc a klepněte na **Uklidit vybrané**.
  Mapa je skutečná mapa vysavače (s tečkou, kde právě je); bez ní se ukáže schematický půdorys. Dál tam jsou **Uklidit vše**, **Do doku**
  (za běhu úklidu) a **Najít vysavač** (vysavač se ozve). Výběr místností funguje, jen když jsou místnosti vysavače
  spárované s půdorysem (`vacuum.roomMap`) a vysavač má uloženou mapu rozdělenou na místnosti.

## Topení

Ovladač termohlavice se otevře klepnutím na ikonu plamínku v místnosti na stránce Domů
(samostatná stránka Topení v menu není). Ovladač obsahuje:

- **Kruhový ovladač**: velké číslo je nastavená (cílová) teplota, menší údaj aktuální teplota v místnosti.
  Teplotu změníte tažením prstu po kruhu nebo tlačítky − a +. Když hlavice topí, ovladač se barevně zvýrazní.
- **Ventil**: jak moc je ventil otevřený (0–100 %).
- **Režim**: Vypnuto / Auto (podle plánu) / Topit (ručně).
- **Předvolby**: Plán, Ručně, Boost, Eko, Pryč (jen ty, které hlavice umí).
- Upozornění **Okno otevřeno** a **Slabá baterie**.
- **Plán topení**: otevře editor plánu pracovních dnů. Každý řádek je čas a teplota od tohoto času.
  Čas se posouvá po 15 minutách, teplota po krocích hlavice. Graf nahoře ukazuje teploty během dne.
  **Uložit plán** ho pošle do hlavice, **Zrušit** změny zahodí.

## Zahrádka

Nákres zahrádky shora: truhlíky v řadě na štěrku, za nimi záhon a stavba (budka). Pod každým truhlíkem je
název a stav (**zalévá · 3 min**, **nezalévá**, **nedostupné**).

- **Klepnutím** na truhlík nebo záhon ho vyberete (bílý rámeček). Nic se tím nezapne, aby se zalévání
  nespustilo omylem.
- Vpravo je ovládání vybrané zóny: jak dlouho se zalévá a tlačítko **Začít zalévat** / **Zastavit zalévání**.
  Přepínač **Zalévat automaticky** říká, jestli se zóna zalévá v automatickém zalévání.
- Dole v panelu **Celá zahrádka**: hlavní vypínač **Automatické zalévání** a tlačítko **Zalít vše postupně**.
- Zóna, která se právě zalévá, svítí modře. Nahoře je přehled, co se zalévá a jestli běží automatika.
- Když je zalévání mimo sezónu vypnuté a ventily neodpovídají, ukáže se **nedostupné** a tlačítko nejde stisknout.

Jak dlouho se zalévá a kdy se ventil sám vypne, řídí Home Assistant (dashboard jen zapíná a vypíná).
Zóny se nastavují v Nastavení → Ostatní entity → Zahrádka.

## Radar

Radar se otevírá klepnutím na kartu počasí, záložka **Radar** (v menu vlevo už není).
Mapa se srážkovým radarem (smyčka posledních snímků). Tlačítkem **Přehrát / Zastavit smyčku** se animace
spouští a zastavuje, posuvníkem se vybírá čas snímku. Mapou jde posouvat a přibližovat. Radar potřebuje
internet. Bez něj se ukáže hláška.

## Kamery

Mřížka webkamer z internetu (snímky nebo YouTube přenosy). Nahoře jsou **skupiny** (např. Hory, Česko),
klepnutím se zobrazí jen kamery dané skupiny. Klepnutí na kameru ji otevře na celou obrazovku, šipkami vlevo
a vpravo se přepíná na další. Snímky se samy obnovují. Když kamera nejde načíst, zobrazí se „Kamera je nedostupná“.

## Fotorámeček

- Spustí se sám po nastavené době, kdy na tablet nikdo nesáhne (výchozí 3 minuty), nebo hned tlačítkem
  **Rámeček** v menu.
- Ukazuje fotky z alba v Immichi nebo ze složky na NASu, k tomu hodiny, datum a počasí.
- **Klepnutí** fotorámeček ukončí a vrátí vás na stránku Domů.
- Šipky na levém a pravém okraji listují **vpřed a zpět**. Kolem každé je neviditelná vysoká plocha, stačí
  klepnout kamkoli u okraje do výšky asi poloviny obrazovky.
  Po ručním listování se prezentace na minutu zastaví.
- Může prokládat fotky záběry z webkamer. Když jsou webkamery ve fotorámečku zapnuté, jsou v pravém
  horním rohu dvě ikony: **fotka** = Fotky + kamery, **kamera** = Jen kamery (zapnutá je ta podsvícená). Volba se uloží a platí, dokud ji nezměníte. Když v noci
  vypadnou všechny kamery (jen evropské a je zapnuté jejich vynechání po západu slunce), ukazují se
  i v režimu Jen kamery fotky a pod přepínačem je o tom poznámka.
- U záběru z webkamery je vlevo nahoře **nadpis místa** a pod ním **aktuální teplota**, počasí, země
  a nadmořská výška. Teplota se ukazuje u kamer, kterým je nastavené místo (Nastavení → Webkamery,
  ikona špendlíku); je z meteorologické služby Open-Meteo a obnovuje se po 15 minutách.
- **Noční režim**: v nastavené době (např. 23:30–6:00) je místo fotek černá obrazovka. S Fully Kiosk
  Browserem se displej může i úplně vypnout.
- V Nastavení se fotorámeček sám nespouští, aby se neztratily rozpracované změny.

## Nastavení

Nastavení má vlevo sekce. Změny v sekcích Místnosti, Ostatní entity, Webkamery a Fotorámeček se projeví
až po klepnutí na **Uložit** (dokud nejsou uložené, svítí „Neuložené změny“). Ukládají se přímo do Home
Assistantu k přihlášenému uživateli, takže je po přeinstalaci tabletu nenastavujete znovu. V demu se ukládají
jen do prohlížeče. Když z Nastavení odejdete s neuloženými změnami (menu vlevo, rámeček), aplikace se zeptá:
**Uložit**, **Zahodit změny**, nebo **Zůstat v Nastavení**.

**Kde jsou data a jak o ně nepřijít:**
- Nastavení z aplikace je v Home Assistantu u uživatele, pod kterým je tablet přihlášený, a je i v zálohách HA.
  Nový nebo vymazaný tablet se po přihlášení stejným uživatelem nastaví sám.
- V tabletu (v prohlížeči) zůstává jen adresa HA a přihlášení. Zavřená upozornění jsou také v HA u uživatele.
- Půdorys (rozměry místností), seznam hlavic topení (`heating`), radar a zdroj fotek jsou v souboru `config.local.json` na serveru.
- Pro jistotu si stáhněte **zálohu nastavení** do souboru (Nastavení → Připojení), hlavně před většími změnami.

### Připojení

- Stav spojení, adresa HA, rozlišení displeje.
- **Připojit a přihlásit**: zadání nebo změna adresy HA.
- **Použít adresu ze souboru**: zapomene adresu zadanou v aplikaci.
- **Odhlásit tablet**: smaže přihlášení. Tablet se pak musí znovu přihlásit do HA.
- **Záloha nastavení**:
  - **Stáhnout zálohu** uloží celé nastavení z aplikace do souboru `ha-wall-dashboard-nastaveni-RRRR-MM-DD.json`.
    Pohodlnější je to z počítače: otevřete dashboard v prohlížeči, přihlaste se stejným uživatelem HA a stáhněte.
  - **Nahrát ze zálohy** nastavení ze souboru obnoví a hned uloží do HA (po potvrzení). Hodí se pro nový tablet
    nebo jiného uživatele HA.
  - **Smazat nastavení z aplikace** vrátí entity na hodnoty z konfiguračního souboru. Před smazáním se aplikace
    zeptá; vrátit to jde jen nahráním zálohy.

### Místnosti

Vlevo seznam místností, vpravo podrobnosti vybrané místnosti:

- **Název**, **Oblast v Home Assistantu**. Tlačítko **Doplnit z oblasti** samo najde světla a čidla z oblasti HA.
- **Světla** (ikona žárovky přepne všechna), **Další světla** (jen se započítají do jasu místnosti).
- **Teplota**, **Vlhkost**, **Pohybové čidlo**, **Topení** (hlavice: v místnosti se ukáže ikona plamínku, která otevře její ovladač).
- **Poloha ikony topení**: tlačítko **Upravit polohu** (viz níže). **Automaticky** v okně = ikona je dole vedle názvu a teploty.
- Svítidla a LED pásky v půdorysu (u pásku poloha, délka a jestli je svislý), poloha názvu a teploty, skrytí názvu.
- **Vánoční stromek** a **Domácí kino** (televize): entita zásuvky, název a poloha.
- **Upravit polohu**: každá poloha ikony v půdorysu (svítidlo, LED pásek, topení, stromek, televize) se nastavuje v jednom
  okně, takže ve formuláři zabírá jediný řádek (souhrn „X 590, Y 180“ a tlačítko). V okně:
  - **náhled půdorysu**: klepnutím na místo, nebo přetažením se ikona přesune a souřadnice se doplní samy; ikona zůstane
    uvnitř místnosti. U televize nahoře vyberete, co přesouváte (ikona, začátek či konec obrazovky),
  - **Poloha X a Y** (u LED pásku i délka a Svisle) jdou zadat i číslem,
  - **šipky** posunou vybraný bod o 1, 5 nebo 20 (jde to i šipkami na klávesnici),
  - **Přiblížit na místnost** zvětší náhled na vybranou místnost a ukáže mřížku po 20,
  - **Použít polohu** změnu převezme (uloží se až tlačítkem Uložit v Nastavení), **Zrušit** nechá původní polohu.
- **Poloha místnosti v půdorysu (pokročilé)**: kde místnost leží a jak je velká. U místností z konfiguračního souboru
  jen pro informaci (mění se v souboru `config.local.json` na serveru), u nově přidané místnosti jde upravit.
- **Nová místnost**, **Smazat místnost**.

Entity se vybírají ze seznamu s vyhledáváním. Entity z vybrané oblasti jsou nahoře.

### Ostatní entity

Slunce v horní liště, předpověď počasí, grafy teplot (na hlavní stránce
jsou první dva), vysavač včetně polohy v půdorysu, scény a **Zahrádka**: truhlíky a záhony (název, druh,
ventil, spínač automatiky), hlavní vypínač automatického zalévání, postupné zalévání a popisek stavby.

### Upozornění

Co se hlásí v čipu Upozornění: okna a dveře, spotřebiče (název, stav programu, dvířka), hranice slabé
baterie a baterie, které nehlásit (např. telefony), po kolika minutách hlásit nedostupná zařízení, spotřební
díly vysavače, obsazení disků a stav NAS, připojení k internetu, upozornění z předpovědi (mráz, vítr) a výstrahy
počasí, kalendáře, seznamy úkolů a vlastní připomínky (entita ve stavu „zapnuto“ s vlastním textem).
Prázdné číselné pole = výchozí hodnota. V sekci **Vyskakovací okno na celou obrazovku** se zapíná okno s novými
upozorněními, volí se od jaké závažnosti vyskakuje a vybírají se **kritické poplachy** (čidla kouře, plynu, vody).

### Webkamery

Seznam kamer: název, skupina, typ (**Snímek** = obrázek z adresy, **YouTube** = přenos), adresa, jak často se
snímek obnovuje, zdroj (zobrazí se na celé obrazovce) a zda se kamera ukazuje ve fotorámečku a zda je **mimo Evropu** (jiné časové pásmo). Kamery jde
přesouvat šipkami a hledat. Pozor: provozovatel kamery musí povolit zobrazení jejího snímku na cizí stránce,
jinak se nenačte.

**Místo kamery** (ikona špendlíku v řádku kamery; svítí, když je místo nastavené): napište název místa,
klepněte na **Najít** a vyberte správný výsledek (s krajem, zemí a výškou). Když místo nenajdete, zadejte
šířku a délku ručně (např. z mapy) a případně nadmořskou výšku – na horách zpřesní teplotu. Podle místa se
ve fotorámečku u kamery ukazuje aktuální teplota.

### Fotorámeček

Zapnutí po nečinnosti (sekundy), doba zobrazení fotky, náhodné pořadí, zobrazení fotek na výšku a na šířku
(rozostřené pozadí, dvě vedle sebe, černé pozadí, ořez), pohyb fotek (vypnutý, jemný, plný), webkamery
ve fotorámečku (volitelně bez evropských kamer po západu slunce, aby se nezobrazovala tma; kamery označené „Mimo EU“ zůstávají), režim jen webkamery bez fotek (totéž jako přepínač na rámečku) a noční režim.

### Aplikace

- **Verze v tabletu** (která běží), **Verze na serveru** (nasazená na NASu) a **Nejnovější vydání** na GitHubu.
- **Zkontrolovat aktualizace**: zjistí verzi na NASu i nejnovější vydání (potřebuje internet). Ukáže, co je nového.
- Když je na NASu novější verze, než běží v tabletu, objeví se tlačítko **Aktualizovat na …**: stránka se načte
  znovu v nové verzi.
- Když je na GitHubu novější vydání, než má NAS, stáhne ho NAS při příští automatické aktualizaci. Hned to jde
  v DSM: Ovládací panel → Plánovač úloh → úloha aktualizace → **Spustit**. Pak v tabletu znovu Zkontrolovat
  aktualizace a Aktualizovat. Samotný tablet novou verzi na NAS stáhnout neumí.

## Mobilní aplikace

Pro telefon mají stejná data vlastní obrazovky na výšku. Otevřou se na adrese dashboardu s `/mobil.html` na konci
(např. `http://<IP-NASu>:8099/mobil.html`). Pro Android je i aplikace, soubor
`ha-dashboard.apk` u vydání na GitHubu. Po instalaci běží v ukázkovém režimu, dokud ji nepřipojíte.

| obrazovka | co na ní je |
|---|---|
| Domů | teploty, počet rozsvícených světel se **Zhasnout vše** a místnosti. Klepnutí na dlaždici přepne světlo, televizi nebo stromek, ikona posuvníků otevře jas a barvu, plamínek topení, teplota a vlhkost graf historie. |
| Topení | hlavice: cílová teplota, režim, předvolby, plán |
| Zahrádka | výběr truhlíku nebo záhonu v nákresu, pod ním zalévání a automatika |
| Zařízení | vysavač (klepnutí na název = úklid vybraných místností), spotřebiče, okna a dveře |
| Nastavení | připojení, místnosti, ostatní entity a upozornění |

- **Zvonek** vpravo nahoře ukazuje upozornění. Zavření křížkem platí i na dashboardu na zdi. Přes celou obrazovku
  se na telefonu ukáže jen kritický poplach, a to při otevřené aplikaci.
- **Tlačítko Zpět** zavře okno, pak se vrátí na Domů.
- **Nastavení je společné** s dashboardem na zdi, pokud je v obou přihlášený stejný uživatel HA. Úprava místnosti
  v telefonu se tedy projeví i na zdi.
- Počasí, kamery a fotorámeček v mobilní aplikaci nejsou.

### Připojení aplikace k Home Assistantu

Aplikace se připojuje jen přes `https`. Doma i na cestách k tomu slouží Tailscale, HA se nevystavuje do internetu.

1. V HA nainstalujte doplněk **Tailscale**, nastavte `share_homeassistant: serve`, přihlaste ho ke svému účtu a ve správě
   Tailscale zapněte MagicDNS a HTTPS Certificates.
2. V HA v **Nastavení → Systém → Síť → HTTP server** zapněte `Trust X-Forwarded-For` a mezi důvěryhodné proxy přidejte
   `127.0.0.1`. HA se po uložení restartuje a nové nastavení je potřeba **do 5 minut potvrdit**, jinak se vrátí původní.
3. V telefonu zapněte Tailscale. V aplikaci otevřete **Nastavení → Připojení**, zadejte adresu
   (např. `https://homeassistant.nazev-site.ts.net`, bez portu) a klepněte na **Připojit a přihlásit**.
4. Přihlaste se stejným uživatelem HA jako na zdi. Místnosti a ostatní nastavení se načtou samy.

- **„Nepodařilo se připojit“:** zapněte Tailscale a klepněte na **Zkusit znovu**.
- **„Nejste přihlášeni“:** přihlášení se nedokončilo nebo vypršelo. Klepněte na **Připojit a přihlásit**.
- **Zpět do dema** aplikaci od HA odpojí.

### Widgety na ploše telefonu

Widget ukazuje na ploše dlaždice s tlačítky a čidly, aplikaci kvůli nim otevírat nemusíte. Widgetů může být víc
a každý má vlastní obsah (nejvýš 12 dlaždic). Aplikace musí být přihlášená k Home Assistantu.

1. **Přidání:** v aplikaci **Nastavení → Připojení → Upravit widgety → Přidat widget na plochu**. Když telefon žádné
   okno neukáže, podržte prst na prázdném místě plochy, zvolte Widgety a najděte HA Dashboard.
2. **Obsah:** klepněte na prázdný widget, nebo otevřete **Upravit widgety**, a vyberte tlačítka a čidla. Jdou
   přejmenovat, posunout dopředu a odebrat. Vše se ukládá hned.
3. **Velikost:** podržte widget a táhněte za okraj. Dlaždice se přerovnají; co se nevejde, se ukáže po zvětšení.

- **Tlačítka:** světla, zásuvky a přepínače, ventilátory a žaluzie klepnutí přepne, scény, skripty a tlačítka spustí.
  Vrata a dveře widget jen ukazuje, aby se neotevřely omylem.
- **Čidla** (teplota, vlhkost, okna, pohyb, hlavice…) se načítají přibližně každých 15 minut, po každém klepnutí na
  tlačítko a po odchodu z aplikace. Hned je obnoví klepnutí na čidlo nebo na šipku vpravo dole.
- Dole je čas posledního načtení. **Bez spojení** a šedé hodnoty znamenají, že HA neodpovídá: mimo domov zapněte Tailscale.
- **Přihlaste se v aplikaci:** přihlášení vypršelo, otevřete aplikaci.
- Na telefonech Xiaomi může systém obnovování na pozadí omezit. Pomůže povolit aplikaci automatické spouštění.

### Aktualizace aplikace v telefonu

Platí pro aplikaci nainstalovanou ze souboru `ha-dashboard.apk` z vydání na GitHubu. Aplikace přibližně každých
6 hodin (na pozadí jen přes Wi-Fi) a při otevření zkontroluje nové vydání, stáhne ho a nainstaluje, až ji opustíte.
Nastavení i přihlášení zůstávají.

- **Jednou je potřeba ji povolit:** na Domů klepněte na **Povolit aktualizace** a v systému zapněte instalaci
  z tohoto zdroje.
- Pokud telefon tichou instalaci nedovolí (Android 11 a starší vždy, Xiaomi a jiné někdy), objeví se na Domů tlačítko
  **Nainstalovat**. Otevře systémový instalátor, kde aktualizaci potvrdíte.
- Stav a ruční kontrola jsou v **Nastavení → Připojení → Aktualizace aplikace**.

## Aktualizace

Nic dělat nemusíte. NAS si nové vydání stáhne sám (obvykle v noci) a tablet se do 10 minut sám obnoví.
Pokud jste zrovna v Nastavení, počká, až z něj odejdete. Nastavení i přihlášení zůstávají. Ručně jde
verzi zkontrolovat v **Nastavení → Aplikace**.

## Řešení potíží

| problém | co udělat |
|---|---|
| „Nepodařilo se připojit k Home Assistantu“ | Zkontrolujte, že HA běží. **Zkusit znovu**, případně zadejte adresu znovu v okně pod chybou. |
| Po přihlášení se tablet vrací na přihlášení pořád dokola | V HA chybí adresa dashboardu v `cors_allowed_origins`. |
| „Dashboard se nespustil“ s chybami v config.json | Chyba v konfiguračním souboru na NASu. Hláška říká, který klíč je špatně. |
| Světlo nebo čidlo nereaguje nebo nemá hodnotu | Entita v HA neexistuje nebo je nedostupná. Zkontrolujte výběr v Nastavení. |
| Tablet je pomalý, animace trhají | Přidejte na konec adresy `?lowpower` (vypne rozostření skla). |
| Fotky se nezobrazují | Fotorámeček neumí HEIC ani video. U Immiche zkontrolujte název alba v konfiguraci. |
| Radar nebo kamery nejdou | Potřebují internet. |

### Doporučené nastavení Fully Kiosk Browseru

- Start URL `http://<IP-NASu>:8099/`.
- Web Content Settings: zapnout JavaScript, vypnout zoom.
- Device Management: Keep Screen On.
- Spořič obrazovky ve Fully vypnout (fotorámeček řeší dashboard).
- Pro vypínání displeje v noci: Advanced Web Settings → Enable JavaScript Interface.

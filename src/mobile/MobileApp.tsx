import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { AlertPopup } from "../components/AlertPopup";
import { ConnectForm } from "../components/ConnectForm";
import { GardenPage } from "../components/GardenPage";
import { HeaterCard } from "../components/HeaterCard";
import { HeaterModal } from "../components/HeaterModal";
import { HeaterScheduleModal } from "../components/HeaterScheduleModal";
import { HistoryModal } from "../components/HistoryModal";
import { Icon, type IconName } from "../components/Icon";
import { LightDetailModal } from "../components/LightDetailModal";
import { SettingsPage, type SettingsGuard } from "../components/SettingsPage";
import { VacuumRoomsModal } from "../components/VacuumRoomsModal";
import type { DashboardConfig } from "../config/types";
import { HassProvider, useConfig, useHass } from "../ha/HassContext";
import { roomBrightness } from "../ha/actions";
import { useAlertPopup } from "../hooks/useAlertPopup";
import { useAlerts } from "../hooks/useAlerts";
import { useClock } from "../hooks/useClock";
import { topSeverity } from "../utils/alerts";
import { hexToRgbTriplet } from "../utils/color";
import { heaterForRoom } from "../utils/heating";
import { AlertsSheet } from "./AlertsSheet";
import { AppUpdates, UpdateBanner } from "./AppUpdates";
import { DevicesScreen } from "./DevicesScreen";
import { HomeScreen } from "./HomeScreen";
import type { MobileSheet, MobileTab } from "./nav";
import { useMobileNav } from "./useMobileNav";
import { homeWidgets } from "./widgets";
import { WidgetsSection, WidgetsSheet } from "./WidgetsSheet";

const TABS: Array<{ id: MobileTab; label: string; icon: IconName }> = [
  { id: "home", label: "Domů", icon: "home" },
  { id: "heating", label: "Topení", icon: "flame" },
  { id: "garden", label: "Zahrádka", icon: "leaf" },
  { id: "devices", label: "Zařízení", icon: "vacuum" },
  { id: "settings", label: "Nastavení", icon: "settings" },
];

function Shell() {
  const cfg = useConfig();
  const { client, entities, error, ready, status } = useHass();
  const now = useClock(30_000);
  const alerts = useAlerts(now);
  // na telefonu vyskočí jen kritický poplach, ostatní upozornění jsou pod zvonkem
  const popup = useAlertPopup(alerts.alerts, now, true);

  // odchod z Nastavení s neuloženými změnami: nejdřív se zeptat
  const guard = useRef<SettingsGuard | null>(null);
  const leaving = useRef(false);
  const [leaveTo, setLeaveTo] = useState<MobileTab | null>(null);
  const [leaveBusy, setLeaveBusy] = useState(false);
  const blockLeave = useCallback((to: MobileTab) => {
    // otevřený výběr entity nebo polohy v Nastavení: Zpět zavře nejdřív ten (klepnutí na pozadí okna)
    const dialog = document.querySelector<HTMLElement>(".settings .picker-backdrop");
    if (dialog) {
      dialog.click();
      return true;
    }
    if (leaving.current || !guard.current?.dirty) {
      leaving.current = false;
      return false;
    }
    setLeaveTo(to);
    return true;
  }, []);
  const nav = useMobileNav(blockLeave);

  // klepnutí na prázdný widget na ploše otevře rovnou výběr jeho obsahu
  const openSheet = nav.open;
  useEffect(() => {
    const handle = homeWidgets.addListener("open", ({ id }) => openSheet({ kind: "widgets", focus: id }));
    return () => void handle.then((h) => h.remove());
  }, [openSheet]);

  const leave = async (save: boolean) => {
    const to = leaveTo;
    if (!to) return;
    if (save && guard.current) {
      setLeaveBusy(true);
      const ok = await guard.current.save();
      setLeaveBusy(false);
      if (!ok) return setLeaveTo(null);
    }
    setLeaveTo(null);
    leaving.current = true;
    nav.go(to);
  };

  const ambient = useMemo(() => Math.min(1, cfg.floorplan.rooms.reduce((a, r) => a + roomBrightness(r, entities), 0) / 3.2), [cfg.floorplan.rooms, entities]);
  const themeVars = {
    "--accent": cfg.theme.accent,
    "--accent-rgb": hexToRgbTriplet(cfg.theme.accent, "94,224,255"),
    "--light": cfg.theme.light,
    "--light-rgb": hexToRgbTriplet(cfg.theme.light),
  } as CSSProperties;

  if (error) {
    return (
      <div className="center-msg m-center">
        <Icon name="wifiOff" size={48} style={{ color: "#ff9d9d" }} />
        <h1>Nepodařilo se připojit k Home Assistantu</h1>
        <p>Jste-li mimo domov, zkontrolujte, že je v telefonu zapnutý Tailscale.</p>
        <pre>{error}</pre>
        <button type="button" className="btn-pill" onClick={() => location.reload()}>
          Zkusit znovu
        </button>
        <div className="center-connect">
          <ConnectForm currentUrl={cfg.hass.url} />
        </div>
      </div>
    );
  }
  if (!ready) {
    return (
      <div className="center-msg">
        <p>Připojuji k Home Assistantu…</p>
      </div>
    );
  }

  const top = topSeverity(alerts.alerts);
  const count = alerts.alerts.length;
  const title = nav.tab === "home" ? cfg.floorplan.title || "Domov" : TABS.find((t) => t.id === nav.tab)!.label;

  return (
    <div className="m-app" style={themeVars}>
      <div className="ambient" style={{ opacity: ambient }} aria-hidden="true" />
      <header className="m-top">
        <h1>{title}</h1>
        {client?.isDemo && <span className="m-demo">Demo</span>}
        <button type="button" className={`icon-btn m-bell${top ? ` m-bell--${top}` : ""}`} onClick={() => nav.open({ kind: "alerts" })} aria-label={count ? `Upozornění: ${count}` : "Upozornění: vše v pořádku"}>
          <Icon name="bell" size={22} />
          {count > 0 && <b>{count}</b>}
        </button>
      </header>
      {status !== "connected" && (
        <div className="m-offline" role="status">
          <Icon name="wifiOff" size={18} /> Spojení s domem se obnovuje. Mimo domov zkontrolujte Tailscale.
        </div>
      )}

      {/* klíč = obrazovka: každá začíná nahoře */}
      <main className={`m-main m-main--${nav.tab}`} key={nav.tab}>
        {nav.tab === "home" && <UpdateBanner />}
        {nav.tab === "home" && <HomeScreen onOpen={nav.open} />}
        {nav.tab === "heating" &&
          (cfg.heating?.length ? (
            cfg.heating.map((h) => <HeaterCard key={h.entity} heater={h} onSchedule={() => nav.open({ kind: "plan", entity: h.entity })} />)
          ) : (
            <p className="m-empty">Žádné hlavice topení. Přidávají se v konfiguraci v části „heating“.</p>
          ))}
        {nav.tab === "garden" && <GardenPage />}
        {nav.tab === "devices" && <DevicesScreen onOpen={nav.open} />}
        {nav.tab === "settings" && <SettingsPage mobile guard={guard} extra={
              <>
                <WidgetsSection onOpen={() => nav.open({ kind: "widgets" })} />
                <AppUpdates />
              </>
            } />}
      </main>

      <nav className="m-nav" aria-label="Hlavní menu">
        {TABS.map((t) => (
          <button key={t.id} type="button" className={`m-nav-btn${nav.tab === t.id ? " m-nav-btn--active" : ""}`} aria-current={nav.tab === t.id ? "page" : undefined} onClick={() => nav.go(t.id)}>
            <Icon name={t.icon} size={23} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      {nav.sheet && <Sheet sheet={nav.sheet} alerts={alerts} onClose={nav.close} />}

      {leaveTo && (
        <div className="chart-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="leave-title">
          <div className="chart-modal leave-modal">
            <h2 id="leave-title" className="chart-title">
              Neuložené změny v Nastavení
            </h2>
            <p className="leave-text">Co s nimi?</p>
            <div className="btn-row">
              <button type="button" className="btn-pill btn-pill--primary" disabled={leaveBusy} onClick={() => void leave(true)}>
                <Icon name="check" size={18} /> {leaveBusy ? "Ukládám…" : "Uložit"}
              </button>
              <button type="button" className="btn-pill" disabled={leaveBusy} onClick={() => void leave(false)}>
                Zahodit změny
              </button>
              <button type="button" className="btn-pill" disabled={leaveBusy} onClick={() => setLeaveTo(null)}>
                Zůstat v Nastavení
              </button>
            </div>
          </div>
        </div>
      )}
      <AlertPopup items={popup.items} onConfirm={popup.confirm} />
    </div>
  );
}

/** Okno podle stavu navigace. Co v configu už není (smazaná místnost), se neukáže. */
function Sheet({ sheet, alerts, onClose }: { sheet: MobileSheet; alerts: ReturnType<typeof useAlerts>; onClose: () => void }) {
  const cfg = useConfig();
  switch (sheet.kind) {
    case "lights": {
      const room = cfg.floorplan.rooms.find((r) => r.id === sheet.roomId);
      return room ? <LightDetailModal spec={{ room, focus: sheet.focus }} onClose={onClose} /> : null;
    }
    case "heater": {
      const heater = heaterForRoom({ name: sheet.name, heater: sheet.entity }, cfg.heating);
      return heater ? <HeaterModal heater={heater} onClose={onClose} /> : null;
    }
    case "plan": {
      const heater = cfg.heating?.find((h) => h.entity === sheet.entity);
      return heater ? <HeaterScheduleModal heater={heater} onClose={onClose} /> : null;
    }
    case "history":
      return <HistoryModal compact spec={sheet.spec} onClose={onClose} />;
    case "vacuum":
      return <VacuumRoomsModal onClose={onClose} />;
    case "alerts":
      return <AlertsSheet state={alerts} onClose={onClose} />;
    case "widgets":
      return <WidgetsSheet focus={sheet.focus} onClose={onClose} />;
  }
}

/** Mobilní aplikace (vstup `mobil.html`): stejné připojení, data a nastavení jako nástěnný dashboard, obrazovky na výšku. */
export function MobileApp({ config }: { config: DashboardConfig }) {
  return (
    <HassProvider config={config}>
      <Shell />
    </HassProvider>
  );
}

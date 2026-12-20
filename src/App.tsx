import { lazy, Suspense, useMemo, useRef, useState, type CSSProperties } from "react";
import type { DashboardConfig } from "./config/types";
import { HassProvider, useConfig, useHass } from "./ha/HassContext";
import { roomBrightness } from "./ha/actions";
import { useClock } from "./hooks/useClock";
import { useAlertPopup } from "./hooks/useAlertPopup";
import { useAlerts } from "./hooks/useAlerts";
import { useAppUpdate } from "./hooks/useAppUpdate";
import { useIdle } from "./hooks/useIdle";
import { hexToRgbTriplet } from "./utils/color";
import { isInTimeWindow } from "./utils/format";
import { AlertPopup } from "./components/AlertPopup";
import { CamerasPage } from "./components/CamerasPage";
import { ConnectForm } from "./components/ConnectForm";
import { GardenPage } from "./components/GardenPage";
import { HeatingPage } from "./components/HeatingPage";
import { HomePage } from "./components/HomePage";
import { Icon } from "./components/Icon";
import { NavRail, type PageId } from "./components/NavRail";
import { PhotoFrame } from "./components/PhotoFrame";
import { PlaceholderPage } from "./components/PlaceholderPage";
import { SettingsPage, type SettingsGuard } from "./components/SettingsPage";
import { Stage } from "./components/Stage";
import { TopBar } from "./components/TopBar";

/** Stránka Radar s mapou (Leaflet) se načte až při otevření, ať úvodní stránka zůstane lehká. */
const RadarPage = lazy(() => import("./components/RadarPage").then((m) => ({ default: m.RadarPage })));

function Dashboard() {
  const cfg = useConfig();
  const { entities, error, ready } = useHass();
  const now = useClock(1000);
  const [page, setPage] = useState<PageId>("home");
  // V Nastavení se fotorámeček sám nespouští (rozpracované změny by se ztratily)
  const { idle, wake, start } = useIdle(cfg.photoFrame.idleSeconds * 1000, cfg.photoFrame.enabled && page !== "settings");
  // upozornění: horní lišta a okno na celou obrazovku (při nastavování a v noční černé obrazovce jen kritické poplachy)
  const alertsState = useAlerts(now);
  const blackout = !!cfg.photoFrame.blackout && isInTimeWindow(now, cfg.photoFrame.blackout.from, cfg.photoFrame.blackout.to);
  const alertPopup = useAlertPopup(alertsState.alerts, now, page === "settings" || blackout);
  // nová verze z NASu → obnovit stránku (ne uprostřed úprav v Nastavení)
  useAppUpdate(page !== "settings");
  const startPhotoFrame = () => {
    setPage("home");
    start();
  };

  // Odchod z Nastavení s neuloženými změnami: nejdřív se zeptat (Uložit / Zahodit / Zůstat)
  const settingsGuard = useRef<SettingsGuard | null>(null);
  const [leaveTo, setLeaveTo] = useState<PageId | "frame" | null>(null);
  const [leaveBusy, setLeaveBusy] = useState(false);
  const go = (to: PageId | "frame") => (to === "frame" ? startPhotoFrame() : setPage(to));
  const navigate = (to: PageId | "frame") => {
    if (page === "settings" && to !== "settings" && settingsGuard.current?.dirty) setLeaveTo(to);
    else go(to);
  };
  const leaveSave = async () => {
    if (!leaveTo || !settingsGuard.current) return;
    setLeaveBusy(true);
    const ok = await settingsGuard.current.save();
    setLeaveBusy(false);
    const to = leaveTo;
    setLeaveTo(null);
    if (ok) go(to);
  };

  // Po návratu z fotorámečku vždy zpět na hlavní stránku
  const onWake = () => {
    wake();
    setPage("home");
  };

  // Teplé podsvícení celé plochy podle součtu jasů
  const ambient = useMemo(() => {
    const sum = cfg.floorplan.rooms.reduce((a, r) => a + roomBrightness(r, entities), 0);
    return Math.min(1, sum / 3.2);
  }, [cfg.floorplan.rooms, entities]);

  const themeVars = {
    "--accent": cfg.theme.accent,
    "--accent-rgb": hexToRgbTriplet(cfg.theme.accent, "94,224,255"),
    "--light": cfg.theme.light,
    "--light-rgb": hexToRgbTriplet(cfg.theme.light),
  } as CSSProperties;

  if (error) {
    return (
      <div className="center-msg">
        <Icon name="wifiOff" size={48} style={{ color: "#ff9d9d" }} />
        <h1>Nepodařilo se připojit k Home Assistantu</h1>
        <pre>{error}</pre>
        <button className="btn-pill" onClick={() => location.reload()}>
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

  return (
    <Stage width={cfg.stage.width} height={cfg.stage.height}>
      <div className="app" style={themeVars}>
        <div className="ambient" style={{ opacity: ambient }} aria-hidden="true" />
        <NavRail page={page} onNavigate={navigate} onPhotoFrame={cfg.photoFrame.enabled ? () => navigate("frame") : undefined} />
        <main className="main">
          <TopBar now={now} alerts={alertsState} />
          {page === "home" && <HomePage />}
          {page === "settings" && <SettingsPage onPhotoFrame={() => navigate("frame")} guard={settingsGuard} />}
          {page === "radar" && (
            <Suspense fallback={null}>
              <RadarPage />
            </Suspense>
          )}
          {page === "heating" && <HeatingPage />}
          {page === "garden" && <GardenPage />}
          {page === "cameras" && <CamerasPage />}
          {page !== "home" && page !== "settings" && page !== "radar" && page !== "heating" && page !== "garden" && page !== "cameras" && <PlaceholderPage page={page} />}
        </main>
        {leaveTo && (
          <div className="chart-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="leave-title" onClick={() => !leaveBusy && setLeaveTo(null)}>
            <div className="chart-modal leave-modal" onClick={(e) => e.stopPropagation()}>
              <h2 id="leave-title" className="chart-title">
                Neuložené změny v Nastavení
              </h2>
              <p className="leave-text">Změny, které jste v Nastavení udělali, ještě nejsou uložené. Co s nimi?</p>
              <div className="btn-row">
                <button type="button" className="btn-pill btn-pill--primary" disabled={leaveBusy} onClick={leaveSave}>
                  <Icon name="check" size={18} /> {leaveBusy ? "Ukládám…" : "Uložit"}
                </button>
                <button
                  type="button"
                  className="btn-pill"
                  disabled={leaveBusy}
                  onClick={() => {
                    const to = leaveTo;
                    setLeaveTo(null);
                    go(to);
                  }}
                >
                  Zahodit změny
                </button>
                <button type="button" className="btn-pill" disabled={leaveBusy} onClick={() => setLeaveTo(null)}>
                  Zůstat v Nastavení
                </button>
              </div>
            </div>
          </div>
        )}
        {cfg.photoFrame.enabled && <PhotoFrame active={idle} onWake={onWake} now={now} alarm={alertPopup.items.some((a) => a.critical)} />}
        <AlertPopup items={alertPopup.items} onConfirm={alertPopup.confirm} />
      </div>
    </Stage>
  );
}

export default function App({ config }: { config: DashboardConfig }) {
  return (
    <HassProvider config={config}>
      <Dashboard />
    </HassProvider>
  );
}

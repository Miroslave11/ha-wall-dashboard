import { useEffect, useRef, useState } from "react";
import { useConfig, useHass } from "../ha/HassContext";
import { useAlerts } from "../hooks/useAlerts";
import { topSeverity } from "../utils/alerts";
import { czPlural, formatClock, formatDate, formatWeekday, relativeFuture } from "../utils/format";
import { geoFromAttributes } from "../utils/sun";
import { Icon, type IconName } from "./Icon";
import { SunModal } from "./SunModal";

function Chip({ icon, label, value, variant, onClick, expanded }: { icon: IconName; label: string; value: string; variant?: "warm" | "accent" | "warn" | "danger"; onClick?: () => void; expanded?: boolean }) {
  const cls = `chip${variant ? ` chip--${variant}` : ""}`;
  const body = (
    <>
      <span className="chip-icon">
        <Icon name={icon} size={18} strokeWidth={1.7} />
      </span>
      <span className="chip-text">
        <small>{label}</small>
        <b>{value}</b>
      </span>
    </>
  );
  return onClick ? (
    <button className={cls} onClick={onClick} aria-expanded={expanded}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function TopBar({ now }: { now: Date }) {
  const { entities, status } = useHass();
  const { header, radar } = useConfig();
  const [showAlerts, setShowAlerts] = useState(false);
  const [showSun, setShowSun] = useState(false);

  const chipsRef = useRef<HTMLDivElement>(null);

  // seznam upozornění se zavře po 20 s, klepnutím mimo něj nebo klávesou Escape
  useEffect(() => {
    if (!showAlerts) return;
    const id = window.setTimeout(() => setShowAlerts(false), 20_000);
    const onDown = (e: PointerEvent) => {
      if (!chipsRef.current?.contains(e.target as Node)) setShowAlerts(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setShowAlerts(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(id);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [showAlerts]);

  const sun = header.sun ? entities[header.sun] : undefined;
  const sunUp = sun?.state === "above_horizon";
  // poloha domova pro okno Slunce: zone.home z HA, jinak střed mapy radaru
  const geo = geoFromAttributes(entities["zone.home"]?.attributes) ?? (radar ? { lat: radar.lat, lon: radar.lon } : null);
  const { alerts, hidden, dismiss, restoreAll } = useAlerts(now);
  const top = topSeverity(alerts);
  // seznam se zavře sám, když upozornění zmizí (i zavřená, ta jde z něj obnovit)
  const listOpen = showAlerts && alerts.length + hidden.length > 0;

  return (
    <header className="topbar">
      <div className="clock">
        <div className="clock-time">{formatClock(now)}</div>
        <div className="clock-date">
          <b>{formatWeekday(now)}</b>
          <span>{formatDate(now)}</span>
        </div>
      </div>
      <div className="chips" ref={chipsRef}>
        {sun && (
          <Chip
            icon={sunUp ? "sunset" : "sunrise"}
            label={sunUp ? "Západ slunce" : "Východ slunce"}
            value={relativeFuture(String(sunUp ? sun.attributes.next_setting : sun.attributes.next_rising), now.getTime())}
            variant="warm"
            onClick={() => setShowSun(true)}
            expanded={showSun}
          />
        )}
        {status !== "connected" && (
          <Chip icon="wifiOff" label="Home Assistant" value={status === "connecting" ? "Připojuji…" : "Odpojeno"} variant="danger" />
        )}
        <Chip
          icon={top === "info" ? "bell" : top ? "alert" : "check"}
          label="Upozornění"
          value={alerts.length ? `${alerts.length} ${czPlural(alerts.length, "aktivní", "aktivní", "aktivních")}` : "Vše v pořádku"}
          variant={top === "danger" ? "danger" : top === "warn" ? "warn" : top === "info" ? "accent" : undefined}
          onClick={alerts.length || hidden.length ? () => setShowAlerts((v) => !v) : undefined}
          expanded={listOpen}
        />
        {listOpen && (
          <div className="popover alerts-pop glass" role="dialog" aria-label="Aktivní upozornění">
            {alerts.map((a) => (
              <div className={`popover-item alert-item alert-item--${a.severity}`} key={a.id}>
                <Icon name={a.icon} size={18} />
                <span className="alert-item-text">
                  <b>{a.title}</b>
                  {a.detail && <small>{a.detail}</small>}
                </span>
                <button className="alert-item-close" onClick={() => dismiss(a)} aria-label={`Zavřít upozornění: ${a.title}`}>
                  <Icon name="close" size={16} strokeWidth={2} />
                </button>
              </div>
            ))}
            {alerts.length === 0 && <div className="alerts-empty">Všechna upozornění jsou zavřená</div>}
            {hidden.length > 0 && (
              <button className="alerts-restore" onClick={restoreAll}>
                Znovu zobrazit zavřená ({hidden.length})
              </button>
            )}
          </div>
        )}
      </div>
      {showSun && <SunModal now={now} geo={geo} focus={sunUp ? "set" : "rise"} onClose={() => setShowSun(false)} />}
    </header>
  );
}

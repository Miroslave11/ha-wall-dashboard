import { useEffect } from "react";
import { Icon } from "../components/Icon";
import type { AlertsState } from "../hooks/useAlerts";

/** Seznam aktivních upozornění; zavření křížkem platí i pro nástěnný dashboard (společná data uživatele HA). */
export function AlertsSheet({ state, onClose }: { state: AlertsState; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="chart-backdrop" role="dialog" aria-modal="true" aria-label="Upozornění" onClick={onClose}>
      <div className="chart-modal" onClick={(e) => e.stopPropagation()}>
        <div className="chart-head">
          <h2 className="chart-title">Upozornění</h2>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="Zavřít">
            <Icon name="close" size={20} />
          </button>
        </div>
        {state.alerts.length === 0 && <p className="m-empty">Vše v pořádku.</p>}
        <div className="m-alerts">
          {state.alerts.map((a) => (
            <div className={`popover-item alert-item alert-item--${a.severity}`} key={a.id}>
              <Icon name={a.icon} size={20} />
              <span className="alert-item-text">
                <b>{a.title}</b>
                {a.detail && <small>{a.detail}</small>}
              </span>
              <button type="button" className="alert-item-close" onClick={() => state.dismiss(a)} aria-label={`Zavřít upozornění: ${a.title}`}>
                <Icon name="close" size={18} strokeWidth={2} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

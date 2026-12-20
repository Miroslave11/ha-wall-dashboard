import { useEffect, useRef } from "react";
import type { Alert } from "../utils/alerts";
import { czPlural } from "../utils/format";
import { Icon } from "./Icon";

/** Titulek okna podle počtu a druhu upozornění. */
function heading(items: Alert[], critical: boolean): string {
  if (items.length === 1) return critical ? "Poplach" : items[0].severity === "danger" ? "Nová chyba" : "Nové varování";
  return `${items.length} ${czPlural(items.length, "nové upozornění", "nová upozornění", "nových upozornění")}`;
}

/**
 * Vyskakovací okno na celou obrazovku pro nová upozornění. Nemá časovač, nezavře se klepnutím mimo
 * ani klávesou Escape: vždy ho zavře až tlačítko, tedy potvrzení uživatele.
 * Tři podoby: jedno upozornění (karta), víc upozornění (seznam) a kritický poplach (celá obrazovka v barvě).
 */
export function AlertPopup({ items, onConfirm }: { items: Alert[]; onConfirm: () => void }) {
  const btn = useRef<HTMLButtonElement>(null);
  const critical = items.filter((a) => a.critical);
  const alarm = critical.length > 0;
  const rest = alarm ? items.filter((a) => !a.critical) : [];
  const first = items[0];

  useEffect(() => {
    if (items.length) btn.current?.focus();
  }, [items.length]);

  if (!first) return null;

  if (alarm) {
    const head = critical[0];
    return (
      <div className="alert-popup alert-popup--alarm" role="alertdialog" aria-modal="true" aria-labelledby="alert-popup-title" aria-describedby="alert-popup-detail">
        <span className="alert-popup-ic alert-popup-ic--alarm">
          <Icon name={head.icon} size={72} strokeWidth={1.5} />
        </span>
        <h2 id="alert-popup-title" className="alert-popup-title alert-popup-title--alarm">
          {critical.length > 1 ? `${critical.length} ${czPlural(critical.length, "poplach", "poplachy", "poplachů")}` : head.title}
        </h2>
        <p id="alert-popup-detail" className="alert-popup-detail alert-popup-detail--alarm">
          {critical.length > 1 ? critical.map((a) => `${a.title}: ${a.detail ?? "poplach"}`).join(" · ") : head.detail}
        </p>
        {rest.length > 0 && (
          <p className="alert-popup-more">
            A dále {rest.length} {czPlural(rest.length, "upozornění", "upozornění", "upozornění")}: {rest.map((a) => a.title).join(", ")}
          </p>
        )}
        <button ref={btn} type="button" className="alert-popup-btn alert-popup-btn--alarm" onClick={onConfirm}>
          Potvrdit
        </button>
        <p className="alert-popup-note">Okno se nezavře samo, dokud ho nepotvrdíte.</p>
      </div>
    );
  }

  return (
    <div className="alert-popup" role="alertdialog" aria-modal="true" aria-labelledby="alert-popup-title">
      <div className={`alert-popup-card${items.length > 1 ? " alert-popup-card--list" : ""}`}>
        {items.length === 1 ? (
          <>
            <span className={`alert-popup-ic alert-popup-ic--${first.severity}`}>
              <Icon name={first.icon} size={40} strokeWidth={1.6} />
            </span>
            <p className="alert-popup-kicker">{heading(items, false)}</p>
            <h2 id="alert-popup-title" className="alert-popup-title">
              {first.title}
            </h2>
            {first.detail && <p className="alert-popup-detail">{first.detail}</p>}
          </>
        ) : (
          <>
            <h2 id="alert-popup-title" className="alert-popup-title alert-popup-title--list">
              {heading(items, false)}
            </h2>
            <ul className="alert-popup-list">
              {items.map((a) => (
                <li key={a.id} className={`alert-popup-row alert-popup-row--${a.severity}`}>
                  <Icon name={a.icon} size={26} strokeWidth={1.6} />
                  <span className="alert-popup-row-text">
                    <b>{a.title}</b>
                    {a.detail && <small>{a.detail}</small>}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
        <button ref={btn} type="button" className="alert-popup-btn" onClick={onConfirm}>
          <Icon name="check" size={20} /> Rozumím
        </button>
      </div>
    </div>
  );
}

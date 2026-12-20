import { useState, type ReactNode } from "react";

/**
 * Souhrn polohy („X 590, Y 180“) a tlačítko Upravit polohu, které otevře okno `PositionDialog`.
 * Nápověda a souřadnice jsou až v okně, ve formuláři zabírají jediný řádek.
 */
export function PositionField({ summary, label = "Upravit polohu", children }: { summary: string; label?: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="pos-field">
      <span className="pos-summary">{summary}</span>
      <button type="button" className="btn-pill" onClick={() => setOpen(true)}>
        {label}
      </button>
      {open && children(() => setOpen(false))}
    </div>
  );
}

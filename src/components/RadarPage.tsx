import { useConfig } from "../ha/HassContext";
import { resolveRadar } from "../utils/radar";
import { RadarMap } from "./RadarMap";

/** Stránka Radar: nadpis a mapa se smyčkou radaru přes celou stránku (mapa je v `RadarMap`). */
export function RadarPage() {
  const radar = resolveRadar(useConfig().radar);
  return (
    <section className="page glass radar-page" aria-label="Radar">
      <div className="radar-head">
        <h1 className="card-title">Radar</h1>
        <span className="radar-sub">Srážky{radar.name ? ` · ${radar.name}` : ""}</span>
      </div>
      <RadarMap />
    </section>
  );
}

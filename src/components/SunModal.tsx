import { useEffect, useMemo } from "react";
import { czPlural, formatDate, formatNumber, formatWeekday } from "../utils/format";
import {
  dayOfYear,
  elevationCurve,
  formatDelta,
  formatDuration,
  formatSunTime,
  nextSolstice,
  splitByPhase,
  sunDay,
  sunPosition,
  yearDayLengths,
  type GeoPoint,
} from "../utils/sun";
import { Icon } from "./Icon";

/** Rozměry grafu dráhy slunce (viewBox). */
const ARC = { w: 900, h: 250, left: 34, right: 14, top: 34, horizon: 172, bottom: 226 };
/** Rozměry grafu délky dne v roce (viewBox). */
const YEAR = { w: 900, h: 128, left: 34, right: 14, top: 22, bottom: 104 };

const MONTHS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

function inDays(n: number): string {
  if (n === 0) return "dnes";
  if (n === 1) return "zítra";
  return `za ${n} ${czPlural(n, "den", "dny", "dní")}`;
}

/** Okno Slunce: dráha slunce dnes (oblouk s polohou „teď“) a délka dne během roku. */
export function SunModal({ now, geo, focus, onClose }: { now: Date; geo: GeoPoint | null; focus: "rise" | "set"; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const dayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const lat = geo?.lat;
  const lon = geo?.lon;
  // přepočet jen při změně dne nebo polohy (now se mění každou sekundu)
  const data = useMemo(() => {
    if (lat === undefined || lon === undefined) return null;
    const g = { lat, lon };
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12);
    return {
      day: sunDay(today, g),
      yesterday: sunDay(yesterday, g),
      curve: elevationCurve(today, g, 10),
      year: yearDayLengths(today.getFullYear(), g),
      solstice: nextSolstice(today, g),
    };
  }, [dayKey, lat, lon]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="chart-backdrop" role="dialog" aria-modal="true" aria-label="Slunce" onClick={onClose}>
      <div className="chart-modal sun-modal" onClick={(e) => e.stopPropagation()}>
        <div className="chart-head">
          <span className="sun-modal-icon">
            <Icon name="sun" size={26} />
          </span>
          <div className="wx-now">
            <h2 className="chart-title">Slunce</h2>
            <span className="wx-sub">
              {formatWeekday(now)} {formatDate(now)}
              {data && ` · délka dne ${formatDuration(data.day.dayLength)}`}
            </span>
          </div>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="Zavřít">
            <Icon name="close" size={20} />
          </button>
        </div>
        {data && geo ? <SunContent now={now} geo={geo} focus={focus} data={data} /> : <p className="chart-empty">Poloha domova není známa (zone.home v Home Assistantu).</p>}
      </div>
    </div>
  );
}

type SunData = {
  day: ReturnType<typeof sunDay>;
  yesterday: ReturnType<typeof sunDay>;
  curve: ReturnType<typeof elevationCurve>;
  year: number[];
  solstice: ReturnType<typeof nextSolstice>;
};

function SunContent({ now, geo, focus, data }: { now: Date; geo: GeoPoint; focus: "rise" | "set"; data: SunData }) {
  const { day, yesterday, curve, year, solstice } = data;
  const pos = sunPosition(now, geo);

  // --- oblouk dne ---
  const maxEl = Math.max(10, ...curve.map((p) => p.elevation));
  const minEl = Math.min(-1, ...curve.map((p) => p.elevation));
  const x = (h: number) => ARC.left + (h / 24) * (ARC.w - ARC.left - ARC.right);
  const y = (el: number) => (el >= 0 ? ARC.horizon - (el / maxEl) * (ARC.horizon - ARC.top) : ARC.horizon + (el / minEl) * (ARC.bottom - ARC.horizon));
  const pts = (list: typeof curve) => list.map((p) => `${x(p.h).toFixed(1)},${y(p.elevation).toFixed(1)}`).join(" ");
  const segments = splitByPhase(curve);
  const area = `M${x(0)},${ARC.horizon} L${pts(curve).replace(/ /g, " L")} L${x(24)},${ARC.horizon} Z`;
  const hourOf = (d: Date) => (d.getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 3_600_000;
  const nowH = hourOf(now);
  const nowX = x(nowH);
  const nowY = y(pos.elevation);
  const up = pos.elevation > -0.833;
  const labelRight = nowX < ARC.w - 190;

  // --- rok ---
  const doy = dayOfYear(now);
  const minL = Math.min(...year);
  const maxL = Math.max(...year);
  // rozsah osy s malou rezervou, mřížka po 4 h uvnitř
  const hMin = Math.max(0, Math.floor(minL / 3_600_000) - 1);
  const hMax = Math.min(24, Math.max(hMin + 2, Math.ceil(maxL / 3_600_000) + 1));
  const yx = (i: number) => YEAR.left + (i / (year.length - 1)) * (YEAR.w - YEAR.left - YEAR.right);
  const yy = (ms: number) => YEAR.bottom - ((ms / 3_600_000 - hMin) / (hMax - hMin)) * (YEAR.bottom - YEAR.top);
  const grid: number[] = [];
  for (let h = Math.ceil(hMin / 4) * 4; h <= hMax; h += 4) grid.push(h);
  const solsticeIdx = solstice.date.getFullYear() === now.getFullYear() ? dayOfYear(solstice.date) : -1;
  const delta = day.dayLength - yesterday.dayLength;
  const growing = solstice.kind === "summer";
  const extreme = growing ? maxL : minL;

  const stats: Array<{ label: string; value: string; key?: "rise" | "set" }> = [
    { label: "Svítání", value: formatSunTime(day.dawn) },
    { label: "Východ", value: formatSunTime(day.sunrise), key: "rise" },
    { label: `Poledne · ${formatNumber(day.noonElevation, 0)}°`, value: formatSunTime(day.noon) },
    { label: "Západ", value: formatSunTime(day.sunset), key: "set" },
    { label: "Soumrak", value: formatSunTime(day.dusk) },
  ];

  return (
    <>
      <svg className="sun-arc" viewBox={`0 0 ${ARC.w} ${ARC.h}`} role="img" aria-label={`Dráha slunce dnes, teď ve výšce ${formatNumber(pos.elevation, 0)}°`}>
        <defs>
          <clipPath id="sun-above">
            <rect x="0" y="0" width={ARC.w} height={ARC.horizon} />
          </clipPath>
        </defs>
        {[0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => (
          <g key={h}>
            <line className="sun-grid" x1={x(h)} y1={ARC.top - 10} x2={x(h)} y2={ARC.bottom} />
            <text className="sun-axis" x={x(h)} y={ARC.h - 6} textAnchor="middle">
              {h}
            </text>
          </g>
        ))}
        <rect className="sun-below" x={ARC.left} y={ARC.horizon} width={ARC.w - ARC.left - ARC.right} height={ARC.bottom - ARC.horizon} rx="6" />
        <path className="sun-area" d={area} clipPath="url(#sun-above)" />
        <line className="sun-horizon" x1={ARC.left} y1={ARC.horizon} x2={ARC.w - ARC.right} y2={ARC.horizon} />
        {segments.map((s, i) => (
          <polyline key={i} className={`sun-seg sun-seg--${s.phase}`} points={pts(s.points)} />
        ))}
        {day.sunrise && (
          <g className={focus === "rise" ? "sun-event sun-event--focus" : "sun-event"}>
            <circle cx={x(hourOf(day.sunrise))} cy={ARC.horizon} r="5" />
            <text x={x(hourOf(day.sunrise))} y={ARC.horizon + 22} textAnchor="middle">
              {formatSunTime(day.sunrise)}
            </text>
          </g>
        )}
        {day.sunset && (
          <g className={focus === "set" ? "sun-event sun-event--focus" : "sun-event"}>
            <circle cx={x(hourOf(day.sunset))} cy={ARC.horizon} r="5" />
            <text x={x(hourOf(day.sunset))} y={ARC.horizon + 22} textAnchor="middle">
              {formatSunTime(day.sunset)}
            </text>
          </g>
        )}
        <text className="sun-axis" x={x(hourOf(day.noon))} y={y(day.noonElevation) - 12} textAnchor="middle">
          poledne {formatNumber(day.noonElevation, 0)}°
        </text>
        <g className={up ? "sun-now" : "sun-now sun-now--night"}>
          <circle className="sun-now-halo" cx={nowX} cy={nowY} r="18" />
          <circle className="sun-now-dot" cx={nowX} cy={nowY} r="9" />
          <text x={labelRight ? nowX + 18 : nowX - 18} y={nowY - 16} textAnchor={labelRight ? "start" : "end"}>
            teď {formatSunTime(now)} · {formatNumber(pos.elevation, 0)}°
          </text>
        </g>
      </svg>

      <dl className="chart-stats sun-stats">
        {stats.map((s) => (
          <div key={s.label} className={s.key === focus ? "sun-stat--focus" : undefined}>
            <dt>{s.label}</dt>
            <dd>{s.value}</dd>
          </div>
        ))}
      </dl>

      <div className="sun-year-head">
        <h3>Délka dne během roku</h3>
        <span>{growing ? "Dny se prodlužují" : "Dny se zkracují"}</span>
      </div>
      <svg className="sun-year" viewBox={`0 0 ${YEAR.w} ${YEAR.h}`} role="img" aria-label="Délka dne během roku">
        {grid.map((h) => (
          <g key={h}>
            <line className="sun-grid" x1={YEAR.left} y1={yy(h * 3_600_000)} x2={YEAR.w - YEAR.right} y2={yy(h * 3_600_000)} />
            <text className="sun-axis" x={YEAR.left - 6} y={yy(h * 3_600_000) + 4} textAnchor="end">
              {h} h
            </text>
          </g>
        ))}
        <polyline className="sun-year-line" points={year.map((l, i) => `${yx(i).toFixed(1)},${yy(l).toFixed(1)}`).join(" ")} />
        {solsticeIdx >= 0 && solsticeIdx !== doy && (
          <line className="sun-solstice" x1={yx(solsticeIdx)} y1={YEAR.top - 8} x2={yx(solsticeIdx)} y2={YEAR.bottom} />
        )}
        <circle className="sun-now-halo" cx={yx(doy)} cy={yy(year[doy])} r="12" />
        <circle className="sun-now-dot" cx={yx(doy)} cy={yy(year[doy])} r="6" />
        <text className="sun-today" x={yx(doy) + (doy > 300 ? -16 : 16)} y={yy(year[doy]) - 10} textAnchor={doy > 300 ? "end" : "start"}>
          dnes
        </text>
        {MONTHS.map((m, i) => (
          <text key={m} className="sun-axis" x={yx(dayOfYear(new Date(now.getFullYear(), i, 15)))} y={YEAR.h - 4} textAnchor="middle">
            {m}
          </text>
        ))}
      </svg>

      <dl className="chart-stats sun-stats sun-stats--year">
        <div>
          <dt>Dnes</dt>
          <dd>{formatDuration(day.dayLength)}</dd>
        </div>
        <div>
          <dt>Proti včerejšku</dt>
          <dd>{formatDelta(delta)}</dd>
        </div>
        <div className="sun-stat--focus">
          <dt>{solstice.kind === "winter" ? "Zimní slunovrat" : "Letní slunovrat"}</dt>
          <dd>{inDays(solstice.days)}</dd>
        </div>
        <div>
          <dt>{growing ? "Nejdelší den" : "Nejkratší den"}</dt>
          <dd>{formatDuration(extreme)}</dd>
        </div>
      </dl>
    </>
  );
}

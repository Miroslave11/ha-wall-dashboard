import { useConfig, useEntity, useHass } from "../ha/HassContext";
import { setNumber } from "../ha/actions";
import { formatNumber } from "../utils/format";
import { stepValue, WINDOW_GUARD_FIELDS, type WindowGuardField } from "../utils/windowGuard";

/** Jedna mez: − hodnota +. Ukazuje skutečný stav pomocníka v HA. */
function GuardRow({ field }: { field: WindowGuardField }) {
  const { client } = useHass();
  const id = useConfig().alerts?.windowGuard?.[field.key] ?? field.entity;
  const entity = useEntity(id);
  const value = entity ? Number(entity.state) : NaN;
  const attr = (name: "min" | "max" | "step") => {
    const v = entity?.attributes[name];
    return typeof v === "number" ? v : field[name];
  };
  const change = (direction: 1 | -1) => client && void setNumber(client, id, stepValue(value, direction, attr("min"), attr("max"), attr("step")));

  return (
    <div className="guard-row">
      <span className="guard-label">
        {field.label}
        <span className="hint"> (výchozí {field.initial} {field.unit})</span>
      </span>
      {Number.isFinite(value) ? (
        <div className="guard-stepper">
          <button type="button" className="guard-btn" aria-label={`${field.label}: ubrat`} disabled={value <= attr("min")} onClick={() => change(-1)}>
            −
          </button>
          <span className="guard-value">
            {formatNumber(value, Number.isInteger(value) ? 0 : 1)} {field.unit}
          </span>
          <button type="button" className="guard-btn" aria-label={`${field.label}: přidat`} disabled={value >= attr("max")} onClick={() => change(1)}>
            +
          </button>
        </div>
      ) : (
        <span className="hint">
          Chybí pomocník <code>{id}</code> (číslo {formatNumber(field.min, field.min % 1 ? 1 : 0)} až {field.max}, krok {formatNumber(field.step, field.step % 1 ? 1 : 0)}).
        </span>
      )}
    </div>
  );
}

/** Nastavení → Upozornění → Hlídání otevřeného okna. Mění se hned v HA, ne až tlačítkem Uložit. */
export function SettingsWindowGuard() {
  return (
    <section className="form-section">
      <h2 className="form-section-title">Hlídání otevřeného okna</h2>
      <p className="hint">
        Když teplota v místnosti rychle spadne a venku je zima, Node-RED (nebo automatizace) zapne pomocníka s poplachem. Tady se nastavují jeho meze. Změna se
        ukládá hned do Home Assistantu. Když teploměr posílá hodnoty řidčeji než jednou za nastavenou dobu, porovnává se s jeho předchozí hodnotou.
      </p>
      {WINDOW_GUARD_FIELDS.map((f) => (
        <GuardRow key={f.key} field={f} />
      ))}
    </section>
  );
}

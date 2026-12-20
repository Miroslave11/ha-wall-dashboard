import type { TreeConfig } from "../config/types";
import { useHass } from "../ha/HassContext";
import { Icon } from "./Icon";

/** Minimální dotykový cíl v px. */
const TOUCH = 44;

/**
 * Vánoční stromek (`floorplan.tree`): ikona v půdorysu jako tlačítko, klepnutím se přepne zásuvka.
 * Rozsvícený stromek zeleně září a kolem něj blikají barevná světýlka (CSS `tree-twinkle`).
 */
export function TreeControl({ tree, onToggle }: { tree: TreeConfig; onToggle: (entity: string) => void }) {
  const { entities } = useHass();
  const on = entities[tree.entity]?.state === "on";
  const label = tree.name ?? String(entities[tree.entity]?.attributes.friendly_name ?? "Vánoční stromek");

  return (
    <button
      type="button"
      className={`fixture tree-btn${on ? " tree-btn--on" : ""}`}
      style={{ left: tree.x - TOUCH / 2, top: tree.y - TOUCH / 2, width: TOUCH, height: TOUCH }}
      onClick={() => onToggle(tree.entity)}
      aria-pressed={on}
      aria-label={`${label}, ${on ? "svítí" : "zhasnuto"}`}
    >
      <span className="tree-glow" aria-hidden="true" />
      <span className="tree-ico" aria-hidden="true">
        <Icon name="tree" size={20} strokeWidth={1.7} />
      </span>
      <span className="tree-lights" aria-hidden="true">
        <i /><i /><i /><i />
      </span>
    </button>
  );
}

import { useState } from "react";
import type { ProjectorConfig, RoomConfig, TreeConfig } from "../config/types";
import { useHass } from "../ha/HassContext";
import { type EntityFilter } from "../utils/entityOptions";
import type { HaRegistry } from "../utils/registry";
import { clampToRoom, newProjector, newTree } from "../utils/roomExtras";
import { EntityField } from "./EntityPicker";
import { PlanPicker, type PickerHandle } from "./PlanPicker";

const SWITCH_DOMAINS = ["switch", "input_boolean"];

interface Props {
  room: RoomConfig;
  rooms: RoomConfig[];
  registry: HaRegistry;
  onChange: (fn: (r: RoomConfig) => void) => void;
}

/** Číselné pole souřadnice (po úpravě se bod omezí do místnosti). */
function CoordField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="field field--num">
      <span className="field-label">{label}</span>
      <input
        className="input"
        type="number"
        inputMode="numeric"
        value={value}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (e.target.value !== "" && Number.isFinite(v)) onChange(Math.round(v));
        }}
      />
    </label>
  );
}

/** Nastavení → Místnosti: vánoční stromek a domácí kino (televize) v této místnosti. */
export function SettingsRoomExtras({ room, rooms, registry, onChange }: Props) {
  const filter: EntityFilter = { domains: SWITCH_DOMAINS, areaId: room.area };
  return (
    <>
      <TreeEditor room={room} rooms={rooms} registry={registry} filter={filter} onChange={onChange} />
      <ProjectorEditor room={room} rooms={rooms} registry={registry} filter={filter} onChange={onChange} />
    </>
  );
}

function TreeEditor({ room, rooms, registry, filter, onChange }: Props & { filter: EntityFilter }) {
  const { entities, fileConfig } = useHass();
  const tree = room.tree;
  const on = tree ? entities[tree.entity]?.state === "on" : false;
  const set = (fn: (t: TreeConfig) => void) => onChange((r) => r.tree && fn(r.tree));
  const move = (x: number, y: number) => {
    const p = clampToRoom(room, x, y);
    set((t) => {
      t.x = p.x;
      t.y = p.y;
    });
  };
  const handles: PickerHandle[] = tree ? [{ id: "icon", label: "Stromek", x: tree.x, y: tree.y, icon: "tree" }] : [];

  return (
    <div className="field extra-box">
      <EntityField
        label="Vánoční stromek (zásuvka; ikona v půdorysu ji zapíná a vypíná)"
        filter={filter}
        registry={registry}
        value={tree?.entity}
        onChange={(v) =>
          onChange((r) => {
            if (!v) delete r.tree;
            else if (r.tree) r.tree.entity = v;
            else r.tree = newTree(r, v);
          })
        }
      />
      {tree && (
        <>
          <label className="field">
            <span className="field-label">Název (pro čtečku obrazovky)</span>
            <input
              className="input"
              type="text"
              placeholder="Vánoční stromek"
              value={tree.name ?? ""}
              onChange={(e) => set((t) => void (e.target.value ? (t.name = e.target.value) : delete t.name))}
            />
          </label>
          <PlanPicker
            rooms={rooms}
            width={fileConfig.floorplan.width}
            height={fileConfig.floorplan.height}
            roomId={room.id}
            handles={handles}
            active="icon"
            onActive={() => {}}
            onMove={(_, x, y) => move(x, y)}
            on={on}
          />
          <div className="form-row form-row--4">
            <CoordField label="Poloha X" value={tree.x} onChange={(v) => move(v, tree.y)} />
            <CoordField label="Poloha Y" value={tree.y} onChange={(v) => move(tree.x, v)} />
          </div>
          <span className="hint">Klepněte do náhledu, nebo ikonu přetáhněte. Souřadnice se doplní samy; ikona zůstane uvnitř místnosti „{room.name}“.</span>
        </>
      )}
    </div>
  );
}

const PROJ_HANDLES = [
  { id: "icon", label: "Ikona televize" },
  { id: "start", label: "Začátek obrazovky" },
  { id: "end", label: "Konec obrazovky" },
] as const;

function ProjectorEditor({ room, rooms, registry, filter, onChange }: Props & { filter: EntityFilter }) {
  const { entities, fileConfig } = useHass();
  const [active, setActive] = useState<string>("icon");
  const pj = room.projector;
  const on = pj ? entities[pj.entity]?.state === "on" : false;
  const set = (fn: (p: ProjectorConfig) => void) => onChange((r) => r.projector && fn(r.projector));
  const move = (id: string, x: number, y: number) => {
    const p = clampToRoom(room, x, y);
    set((t) => {
      if (id === "icon") (t.x = p.x), (t.y = p.y);
      else if (id === "start") (t.screen.x1 = p.x), (t.screen.y1 = p.y);
      else (t.screen.x2 = p.x), (t.screen.y2 = p.y);
    });
  };
  const handles: PickerHandle[] = pj
    ? [
        { id: "icon", label: "Ikona televize", x: pj.x, y: pj.y, icon: "tv" },
        { id: "start", label: "Začátek obrazovky", x: pj.screen.x1, y: pj.screen.y1 },
        { id: "end", label: "Konec obrazovky", x: pj.screen.x2, y: pj.screen.y2 },
      ]
    : [];
  const cur = handles.find((h) => h.id === active) ?? handles[0];

  return (
    <div className="field extra-box">
      <EntityField
        label="Domácí kino (televize; ikona v půdorysu ji zapíná, zapnutá září do místnosti)"
        filter={filter}
        registry={registry}
        value={pj?.entity}
        onChange={(v) =>
          onChange((r) => {
            if (!v) delete r.projector;
            else if (r.projector) r.projector.entity = v;
            else r.projector = newProjector(r, v);
          })
        }
      />
      {pj && cur && (
        <>
          <label className="field">
            <span className="field-label">Název (pro čtečku obrazovky)</span>
            <input
              className="input"
              type="text"
              placeholder="Domácí kino"
              value={pj.name ?? ""}
              onChange={(e) => set((t) => void (e.target.value ? (t.name = e.target.value) : delete t.name))}
            />
          </label>
          <div className="seg" role="group" aria-label="Který bod přesouváte">
            {PROJ_HANDLES.map((h) => (
              <button key={h.id} type="button" className={`btn-pill${active === h.id ? " btn-pill--active" : ""}`} aria-pressed={active === h.id} onClick={() => setActive(h.id)}>
                {h.label}
              </button>
            ))}
          </div>
          <PlanPicker
            rooms={rooms}
            width={fileConfig.floorplan.width}
            height={fileConfig.floorplan.height}
            roomId={room.id}
            handles={handles}
            active={cur.id}
            onActive={setActive}
            onMove={move}
            screen={{ start: "start", end: "end", icon: "icon" }}
            on={on}
          />
          <div className="form-row form-row--4">
            <CoordField label={`${cur.label}: X`} value={cur.x} onChange={(v) => move(cur.id, v, cur.y)} />
            <CoordField label={`${cur.label}: Y`} value={cur.y} onChange={(v) => move(cur.id, cur.x, v)} />
          </div>
          <span className="hint">
            Vyberte bod (ikona, začátek či konec obrazovky) a klepněte do náhledu, nebo ho přetáhněte. Záře míří na tu stranu obrazovky, kde je ikona,
            ikonu tedy dejte před televizi.
          </span>
        </>
      )}
    </div>
  );
}

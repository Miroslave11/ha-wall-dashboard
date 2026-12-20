import type { ProjectorConfig, RoomConfig, TreeConfig } from "../config/types";
import { useHass } from "../ha/HassContext";
import { type EntityFilter } from "../utils/entityOptions";
import type { HaRegistry } from "../utils/registry";
import { newProjector, newTree } from "../utils/roomExtras";
import { EntityField } from "./EntityPicker";
import { PositionDialog } from "./PositionDialog";
import { PositionField } from "./PositionField";

const SWITCH_DOMAINS = ["switch", "input_boolean"];

interface Props {
  room: RoomConfig;
  rooms: RoomConfig[];
  registry: HaRegistry;
  onChange: (fn: (r: RoomConfig) => void) => void;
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
  const set = (fn: (t: TreeConfig) => void) => onChange((r) => r.tree && fn(r.tree));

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
          <PositionField summary={`Poloha ikony: X ${tree.x}, Y ${tree.y}`}>
            {(close) => (
              <PositionDialog
                title="Poloha: vánoční stromek"
                room={room}
                rooms={rooms}
                width={fileConfig.floorplan.width}
                height={fileConfig.floorplan.height}
                points={[{ id: "icon", label: "Stromek", x: tree.x, y: tree.y, icon: "tree" }]}
                on={entities[tree.entity]?.state === "on"}
                onClose={close}
                onApply={(res) => {
                  set((t) => Object.assign(t, res.points.icon));
                  close();
                }}
              />
            )}
          </PositionField>
        </>
      )}
    </div>
  );
}

function ProjectorEditor({ room, rooms, registry, filter, onChange }: Props & { filter: EntityFilter }) {
  const { entities, fileConfig } = useHass();
  const pj = room.projector;
  const set = (fn: (p: ProjectorConfig) => void) => onChange((r) => r.projector && fn(r.projector));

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
      {pj && (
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
          <PositionField summary={`Ikona: X ${pj.x}, Y ${pj.y}; obrazovka: ${pj.screen.x1}, ${pj.screen.y1} → ${pj.screen.x2}, ${pj.screen.y2}`}>
            {(close) => (
              <PositionDialog
                title="Poloha: televize (domácí kino)"
                room={room}
                rooms={rooms}
                width={fileConfig.floorplan.width}
                height={fileConfig.floorplan.height}
                points={[
                  { id: "icon", label: "Ikona televize", x: pj.x, y: pj.y, icon: "tv" },
                  { id: "start", label: "Začátek obrazovky", x: pj.screen.x1, y: pj.screen.y1 },
                  { id: "end", label: "Konec obrazovky", x: pj.screen.x2, y: pj.screen.y2 },
                ]}
                screen
                on={entities[pj.entity]?.state === "on"}
                onClose={close}
                onApply={(res) => {
                  const { icon, start, end } = res.points;
                  set((t) => {
                    t.x = icon.x;
                    t.y = icon.y;
                    t.screen = { x1: start.x, y1: start.y, x2: end.x, y2: end.y };
                  });
                  close();
                }}
              />
            )}
          </PositionField>
        </>
      )}
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import { EntityPickerModal } from "../components/EntityPicker";
import { Icon } from "../components/Icon";
import { useHass } from "../ha/HassContext";
import { isNativeApp } from "../utils/native";
import { EMPTY_REGISTRY, type HaRegistry } from "../utils/registry";
import { homeWidgets, MAX_WIDGET_ITEMS, moveUp, toggleItem, WIDGET_FILTER, widgetItem, type HomeWidget, type WidgetItem } from "./widgets";

/** Nastavení → Připojení: vstup do úprav widgetů. V mobilní stránce v prohlížeči (mimo demo) se neukazuje. */
export function WidgetsSection({ onOpen }: { onOpen: () => void }) {
  const { client } = useHass();
  if (!isNativeApp() && !client?.isDemo) return null;
  return (
    <section className="form-section">
      <h2 className="form-section-title">Widgety na ploše</h2>
      <p className="hint">Tlačítka a čidla přímo na ploše telefonu, bez otevírání aplikace.</p>
      <div className="btn-row">
        <button type="button" className="btn-pill" onClick={onOpen}>
          <Icon name="settings" size={18} /> Upravit widgety
        </button>
      </div>
    </section>
  );
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Okno Widgety: přidání na plochu a obsah každého widgetu. Každá změna se hned uloží. */
export function WidgetsSheet({ focus, onClose }: { focus?: number; onClose: () => void }) {
  const { client, entities } = useHass();
  const [widgets, setWidgets] = useState<HomeWidget[] | null>(null);
  const [canPin, setCanPin] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [picking, setPicking] = useState<number | null>(null);
  const [registry, setRegistry] = useState<HaRegistry>(EMPTY_REGISTRY);

  const load = useCallback(() => {
    homeWidgets.list().then(
      (r) => {
        setWidgets(r.widgets);
        setCanPin(r.canPin);
      },
      (e) => setFailure(message(e)),
    );
  }, []);

  useEffect(() => {
    load();
    const handle = homeWidgets.addListener("changed", load);
    return () => void handle.then((h) => h.remove());
  }, [load]);

  useEffect(() => {
    let on = true;
    void client?.fetchRegistry().then((r) => on && setRegistry(r));
    return () => {
      on = false;
    };
  }, [client]);

  const save = (id: number, items: WidgetItem[]) => {
    setWidgets((all) => all?.map((w) => (w.id === id ? { id, items } : w)) ?? null);
    setFailure(null);
    homeWidgets.save({ id, items }).catch((e) => setFailure(`Uložení se nepovedlo: ${message(e)}`));
  };

  const pin = async () => {
    setFailure(null);
    try {
      const { asked } = await homeWidgets.pin();
      setNote(asked ? "Potvrďte přidání v okně telefonu. Když se žádné neukáže, použijte postup níže." : "Plocha telefonu přidání z aplikace neumí, použijte postup níže.");
      load();
    } catch (e) {
      setFailure(message(e));
    }
  };

  const picked = widgets?.find((w) => w.id === picking);

  return (
    <>
      <div className="chart-backdrop" role="dialog" aria-modal="true" aria-label="Widgety na ploše" onClick={onClose}>
        <div className="chart-modal m-widgets" onClick={(e) => e.stopPropagation()}>
          <div className="chart-head">
            <h2 className="chart-title">Widgety na ploše</h2>
            <button className="icon-btn" type="button" onClick={onClose} aria-label="Zavřít">
              <Icon name="close" size={20} />
            </button>
          </div>
          {client?.isDemo && <p className="hint">{isNativeApp() ? "Aplikace běží v ukázkovém režimu. Widget začne fungovat po připojení k Home Assistantu." : "Ukázka: skutečné widgety jsou jen v aplikaci pro Android."}</p>}
          {failure && <p className="form-error">{failure}</p>}
          {widgets?.map((w, i) => (
            <WidgetEditor key={w.id} title={`Widget ${i + 1}`} widget={w} focused={w.id === focus} onSave={(items) => save(w.id, items)} onAdd={() => setPicking(w.id)} />
          ))}
          {widgets && (
            <section className="form-section">
              {widgets.length === 0 && <p className="hint">Na ploše zatím žádný widget není.</p>}
              {canPin && (
                <div className="btn-row">
                  <button type="button" className="btn-pill btn-pill--primary" onClick={() => void pin()}>
                    <Icon name="plus" size={18} /> Přidat widget na plochu
                  </button>
                </div>
              )}
              {note && <p className="hint">{note}</p>}
              <p className="hint">Ručně: podržte prst na prázdném místě plochy, zvolte Widgety a najděte HA Dashboard. Velikost změníte podržením widgetu.</p>
            </section>
          )}
        </div>
      </div>
      {picked && (
        <EntityPickerModal
          title={`Co ukázat (nejvýš ${MAX_WIDGET_ITEMS})`}
          filter={WIDGET_FILTER}
          registry={registry}
          selected={picked.items.map((i) => i.id)}
          multi
          onPick={(id) => save(picked.id, toggleItem(picked.items, id, entities[id]))}
          onClose={() => setPicking(null)}
        />
      )}
    </>
  );
}

function WidgetEditor({ title, widget, focused, onSave, onAdd }: { title: string; widget: HomeWidget; focused: boolean; onSave: (items: WidgetItem[]) => void; onAdd: () => void }) {
  const { entities } = useHass();
  const { items } = widget;
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (focused) ref.current?.scrollIntoView({ block: "start" });
  }, [focused]);

  return (
    <section className="form-section" ref={ref}>
      <h3 className="form-section-title">{title}</h3>
      {items.length === 0 && <p className="hint">Zatím prázdný. Přidejte světla, scény nebo čidla.</p>}
      {items.map((item, i) => (
        <div className="m-widget-item" key={item.id}>
          <label>
            <input
              className="input"
              aria-label={`Název: ${item.name}`}
              defaultValue={item.name}
              onBlur={(e) => {
                const next = widgetItem(item.id, entities[item.id], e.target.value);
                e.target.value = next.name;
                if (next.name !== item.name) onSave(items.map((x) => (x.id === item.id ? { ...x, name: next.name } : x)));
              }}
            />
            <small>{item.service ? "Tlačítko" : "Čidlo"}</small>
          </label>
          <button type="button" className="icon-btn" disabled={i === 0} onClick={() => onSave(moveUp(items, i))} aria-label={`${item.name}: posunout dopředu`}>
            <Icon name="chevronUp" size={20} />
          </button>
          <button type="button" className="icon-btn" onClick={() => onSave(items.filter((x) => x.id !== item.id))} aria-label={`${item.name}: odebrat`}>
            <Icon name="trash" size={18} />
          </button>
        </div>
      ))}
      <div className="btn-row">
        <button type="button" className="btn-pill" onClick={onAdd}>
          <Icon name="plus" size={18} /> Vybrat tlačítka a čidla
        </button>
      </div>
    </section>
  );
}

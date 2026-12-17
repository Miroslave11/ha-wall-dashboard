import { useEffect, useState } from "react";
import type { HeaterConfig } from "../config/types";
import { HeaterCard } from "./HeaterCard";
import { HeaterScheduleModal } from "./HeaterScheduleModal";

/** Ovladač hlavice v okně (klepnutí na ikonu topení v místnosti): stejná karta jako na stránce Topení. */
export function HeaterModal({ heater, onClose }: { heater: HeaterConfig; onClose: () => void }) {
  const [plan, setPlan] = useState<HeaterConfig | null>(null);

  // Escape zavře okno; je-li otevřený plán, zavře ho jeho vlastní obsluha
  useEffect(() => {
    if (plan) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [plan, onClose]);

  return (
    <>
      <div className="chart-backdrop" role="dialog" aria-modal="true" aria-label={`Topení – ${heater.name}`} onClick={onClose}>
        <HeaterCard heater={heater} onSchedule={setPlan} onClose={onClose} />
      </div>
      {plan && <HeaterScheduleModal heater={plan} onClose={() => setPlan(null)} />}
    </>
  );
}

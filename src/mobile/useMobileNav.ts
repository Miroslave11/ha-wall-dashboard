import { useCallback, useEffect, useRef, useState } from "react";
import { parseNav, tabStep, type MobileSheet, type MobileTab, type NavState } from "./nav";

export interface MobileNav extends NavState {
  go: (tab: MobileTab) => void;
  open: (sheet: MobileSheet) => void;
  /** Zavře okno (krok zpět v historii, takže totéž dělá i tlačítko Zpět). */
  close: () => void;
}

/**
 * Navigace mobilní aplikace postavená na historii prohlížeče: tlačítko a gesto Zpět v Androidu
 * zavře okno, pak se vrátí na Domů. `blockLeave(to)` = true zadrží odchod z obrazovky (neuložené změny v Nastavení).
 */
export function useMobileNav(blockLeave: (to: MobileTab) => boolean): MobileNav {
  const [nav, setNav] = useState<NavState>(() => parseNav(history.state));
  const navRef = useRef(nav);
  const block = useRef(blockLeave);
  /** Probíhající krok zpět: druhé rychlé klepnutí na Zavřít by jinak odešlo i z obrazovky. */
  const goingBack = useRef(false);
  useEffect(() => {
    block.current = blockLeave;
  }, [blockLeave]);

  const apply = useCallback((next: NavState) => {
    navRef.current = next;
    setNav(next);
  }, []);

  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      goingBack.current = false;
      const cur = navRef.current;
      const next = parseNav(e.state);
      if (next.tab !== cur.tab && block.current(next.tab)) {
        history.pushState(cur, ""); // zůstat na místě, dokud uživatel nerozhodne
        return;
      }
      apply(next);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [apply]);

  const back = useCallback(() => {
    if (goingBack.current) return;
    goingBack.current = true;
    history.back();
  }, []);

  const go = useCallback(
    (tab: MobileTab) => {
      const cur = navRef.current;
      const step = tabStep(cur.tab, tab);
      if (step === "none" || cur.sheet || goingBack.current) return;
      if (step === "back") return back(); // případné zadržení řeší popstate
      if (block.current(tab)) return;
      const next: NavState = { tab };
      if (step === "push") history.pushState(next, "");
      else history.replaceState(next, "");
      apply(next);
    },
    [apply, back],
  );

  const open = useCallback(
    (sheet: MobileSheet) => {
      if (goingBack.current) return;
      const cur = navRef.current;
      const next: NavState = { tab: cur.tab, sheet };
      // okno z okna (např. z upozornění) nahradí to současné
      if (cur.sheet) history.replaceState(next, "");
      else history.pushState(next, "");
      apply(next);
    },
    [apply],
  );

  const close = useCallback(() => {
    if (navRef.current.sheet) back();
  }, [back]);

  return { ...nav, go, open, close };
}

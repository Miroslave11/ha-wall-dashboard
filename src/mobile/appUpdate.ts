import { Capacitor, registerPlugin } from "@capacitor/core";

/** Stav aktualizací z nativní části (android/…/AppUpdaterPlugin.java). */
export interface UpdateStatus {
  /** Nainstalovaná verze. */
  version: string;
  /** Smí aplikace instalovat aktualizace (povolení „Instalace neznámých aplikací“)? */
  allowed: boolean;
  /** Poslední vydání na GitHubu, pokud už proběhla kontrola. */
  latest?: string | null;
  /** Čas poslední úspěšné kontroly (ms), 0 = ještě neproběhla. */
  checkedAt: number;
  /** Nová verze je stažená a čeká na instalaci. */
  ready: boolean;
  /** Systém chce instalaci potvrdit, sama tedy neproběhne. */
  needsUser: boolean;
  error?: string | null;
}

interface AppUpdaterPlugin {
  getStatus(): Promise<UpdateStatus>;
  check(): Promise<UpdateStatus>;
  install(): Promise<UpdateStatus>;
  openPermission(): Promise<void>;
}

export const appUpdater = registerPlugin<AppUpdaterPlugin>("AppUpdater");

/** Aktualizace umí jen nainstalovaná aplikace, ne stránka `/mobil.html` v prohlížeči. */
export const canSelfUpdate = (): boolean => Capacitor.isNativePlatform();

/** Co uživateli říct a které tlačítko nabídnout jako hlavní. */
export function describeUpdate(s: UpdateStatus): { text: string; action: "allow" | "install" | "check" } {
  if (!s.allowed) return { text: "Aby se aplikace mohla aktualizovat sama, povolte jí instalaci aktualizací.", action: "allow" };
  if (s.ready && s.needsUser) {
    const reason = s.error ? ` (${s.error})` : "";
    return { text: `Verze ${s.latest} je stažená. Klepněte na Nainstalovat a v telefonu instalaci potvrďte.${reason}`, action: "install" };
  }
  if (s.ready) return { text: `Verze ${s.latest} je stažená. Nainstaluje se sama, až aplikaci opustíte.`, action: "install" };
  if (s.error) return { text: s.error, action: "check" };
  if (!s.checkedAt) return { text: "Aktualizace se ještě nekontrolovaly.", action: "check" };
  return { text: "Používáte nejnovější verzi.", action: "check" };
}

/** Má se o aktualizaci říct už na Domů? Jen když bez uživatele neproběhne. */
export const needsAttention = (s: UpdateStatus): boolean => !s.allowed || (s.ready && s.needsUser);

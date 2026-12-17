/**
 * Verze nasazené aplikace. Docker image při sestavení zapíše číslo verze do `/version.txt`.
 * Tablet ho pravidelně čte a po nasazení nové verze stránku sám obnoví (kiosk se jinak nikdy nepřenačte).
 */

export const VERSION_URL = "/version.txt";
/** Jak často se kontroluje nová verze. */
export const VERSION_CHECK_MS = 10 * 60 * 1000;

/**
 * Přečte verzi z obsahu `/version.txt`. Když soubor chybí, server (vývoj i nginx) vrátí
 * místo něj index.html – ten se jako verze nebere, výsledek je pak `null`.
 */
export function parseVersion(text: string | null | undefined): string | null {
  const v = (text ?? "").trim();
  return /^[\w.+-]{1,64}$/.test(v) ? v : null;
}

/** Obnovit stránku? Jen když známe původní i nově nasazenou verzi a liší se. */
export function isNewVersion(loaded: string | null, latest: string | null): boolean {
  return loaded !== null && latest !== null && loaded !== latest;
}

/** Verze nasazená na serveru (`/version.txt`); nedostupná nebo chybí → null. */
export async function fetchServerVersion(): Promise<string | null> {
  try {
    const res = await fetch(VERSION_URL, { cache: "no-store" });
    return res.ok ? parseVersion(await res.text()) : null;
  } catch {
    return null; // NAS chvíli nedostupný (aktualizace kontejneru) → zkusí se příště
  }
}

/** Poslední vydání z GitHubu; bez internetu nebo při chybě null. */
export async function fetchLatestRelease(): Promise<ReleaseInfo | null> {
  try {
    const res = await fetch(RELEASES_URL, { cache: "no-store", headers: { Accept: "application/vnd.github+json" } });
    return res.ok ? parseRelease(await res.json()) : null;
  } catch {
    return null;
  }
}

/** Verze spuštěné aplikace (z package.json při sestavení). */
export const APP_VERSION: string = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "dev";

/** Poslední vydání na GitHubu (veřejné API bez klíče, limit 60 dotazů za hodinu na adresu). */
export const RELEASES_URL = "https://api.github.com/repos/miroslave11/ha-wall-dashboard/releases/latest";

/**
 * Porovná verze "1.2.3" / "v1.2.3": záporné = a je starší, 0 = stejné, kladné = a je novější.
 * Jiný tvar (např. "dev-abc1234") → null.
 */
export function compareVersions(a: string | null | undefined, b: string | null | undefined): number | null {
  const parse = (v: string | null | undefined) => {
    const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec((v ?? "").trim());
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
  };
  const pa = parse(a);
  const pb = parse(b);
  if (!pa || !pb) return null;
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}

export interface ReleaseInfo {
  /** Verze bez "v", např. "1.3.0". */
  version: string;
  /** Datum vydání (ISO) nebo null. */
  date: string | null;
  /** Popis změn (prostý text z GitHubu, zkrácený). */
  notes: string;
}

/**
 * Popis vydání z GitHubu (markdown) → prostý text: bez řádku „Full Changelog“ (jen odkaz),
 * bez značek nadpisů a tučného písma, odkazy jen jako text. Zkráceno na 1200 znaků.
 */
export function cleanNotes(body: string): string {
  return body
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((l) => !/^\s*\**\s*full changelog/i.test(l))
    .map((l) =>
      l
        .replace(/^#{1,6}\s*/, "")
        .replace(/\*\*|__/g, "")
        .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1"),
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 1200);
}

/** Odpověď GitHub API `releases/latest` → ReleaseInfo; nečekaný tvar → null. */
export function parseRelease(raw: unknown): ReleaseInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const tag = typeof r.tag_name === "string" ? r.tag_name.trim().replace(/^v/, "") : "";
  if (!parseVersion(tag)) return null;
  const notes = typeof r.body === "string" ? cleanNotes(r.body) : "";
  return { version: tag, date: typeof r.published_at === "string" ? r.published_at : null, notes };
}

/** Co nabídnout po kontrole verzí. */
export type UpdateState =
  /** Na serveru (NAS) je nasazená jiná verze, než běží v tabletu → stačí obnovit stránku. */
  | { kind: "reload"; version: string }
  /** Na GitHubu je novější vydání, než je nasazené na NASu → NAS ho musí stáhnout. */
  | { kind: "release"; version: string }
  /** Vše aktuální. */
  | { kind: "current" }
  /** Nedá se rozhodnout (žádná odpověď). */
  | { kind: "unknown" };

/**
 * Vyhodnotí verze: běžící v tabletu, nasazená na serveru (`/version.txt`, null = nezjištěno)
 * a poslední vydání na GitHubu (null = nezjištěno).
 */
export function updateState(running: string, server: string | null, latest: string | null): UpdateState {
  // "dev" / "dev-abc1234" (sestavení bez čísla verze) se s běžící verzí nedá porovnat → neobnovovat dokola
  const serverCmp = compareVersions(server, running);
  if (server && serverCmp !== null && serverCmp !== 0) return { kind: "reload", version: server };
  const deployed = serverCmp === null ? running : (server ?? running);
  const cmp = compareVersions(latest, deployed);
  if (latest && cmp !== null && cmp > 0) return { kind: "release", version: latest };
  if (latest && cmp !== null) return { kind: "current" };
  return server ? { kind: "current" } : { kind: "unknown" };
}

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getAuth = vi.fn();
const createConnection = vi.fn();

vi.mock("home-assistant-js-websocket", () => ({
  getAuth: (...args: unknown[]) => getAuth(...args),
  createConnection: (...args: unknown[]) => createConnection(...args),
  createLongLivedTokenAuth: vi.fn(),
  subscribeEntities: vi.fn(),
  callService: vi.fn(),
  ERR_CANNOT_CONNECT: "ERR_CANNOT_CONNECT",
  ERR_HASS_HOST_REQUIRED: "ERR_HASS_HOST_REQUIRED",
  ERR_INVALID_AUTH: "ERR_INVALID_AUTH",
}));

import { clearStoredTokens, connectHass, requestLogin } from "./realClient";

const cfg = { url: "http://ha.local:8123", auth: "oauth" as const };

function fakeConnection() {
  return { addEventListener: vi.fn(), connected: true, close: vi.fn() };
}

describe("connectHass – souběžné přihlášení", () => {
  beforeEach(() => {
    clearStoredTokens();
    getAuth.mockReset();
    createConnection.mockReset();
    createConnection.mockImplementation(() => Promise.resolve(fakeConnection()));
  });

  it("výměnu kódu za token provede jen jednou, i když se connectHass zavolá dvakrát (StrictMode)", async () => {
    getAuth.mockResolvedValue({ accessToken: "t" });
    await Promise.all([connectHass(cfg), connectHass(cfg)]);
    expect(getAuth).toHaveBeenCalledTimes(1);
    expect(createConnection).toHaveBeenCalledTimes(2);
  });

  it("po chybě přihlášení jde zkusit znovu", async () => {
    getAuth.mockRejectedValueOnce(new Error("síť"));
    await expect(connectHass(cfg)).rejects.toThrow("síť");
    getAuth.mockResolvedValue({ accessToken: "t" });
    await connectHass(cfg);
    expect(getAuth).toHaveBeenCalledTimes(2);
  });

  it("po smazání tokenů (odhlášení, změna adresy) se přihlašuje znovu", async () => {
    getAuth.mockResolvedValue({ accessToken: "t" });
    await connectHass(cfg);
    clearStoredTokens();
    await connectHass(cfg);
    expect(getAuth).toHaveBeenCalledTimes(2);
  });
});

describe("connectHass – aplikace v telefonu", () => {
  const app = { ...cfg, url: "https://ha.example.ts.net" };
  const w = window as { Capacitor?: unknown };

  beforeEach(() => {
    w.Capacitor = { isNativePlatform: () => true };
    sessionStorage.clear();
    clearStoredTokens();
    getAuth.mockReset().mockResolvedValue({ accessToken: "t" });
    createConnection.mockReset().mockImplementation(() => Promise.resolve(fakeConnection()));
  });
  afterEach(() => {
    delete w.Capacitor;
    clearStoredTokens();
    history.replaceState(null, "", "/");
  });

  it("sama na přihlášení nepřesměruje (Zpět z přihlašovací stránky by se zacyklilo)", async () => {
    await expect(connectHass(app)).rejects.toThrow("Nejste přihlášeni");
    expect(getAuth).not.toHaveBeenCalled();
  });

  it("po zadání adresy přihlášení spustí, ale jen jednou", async () => {
    requestLogin();
    await connectHass(app);
    expect(getAuth).toHaveBeenCalledTimes(1);
    clearStoredTokens();
    await expect(connectHass(app)).rejects.toThrow("Nejste přihlášeni");
  });

  it("dokončí návrat z přihlášení a odstraní z adresy kód", async () => {
    history.replaceState(null, "", "/?auth_callback=1&code=x");
    await connectHass(app);
    expect(getAuth).toHaveBeenCalledTimes(1);
    expect(location.search).toBe("");
  });

  it("s uloženými tokeny se připojí, s neplatnými požádá o přihlášení", async () => {
    localStorage.setItem("ha-wall-dashboard:tokens", JSON.stringify({ hassUrl: app.url }));
    getAuth.mockRejectedValue("ERR_INVALID_AUTH");
    await expect(connectHass(app)).rejects.toThrow("Nejste přihlášeni");
    expect(getAuth).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("ha-wall-dashboard:tokens")).toBeNull();
  });

  it("nedostupný HA popíše slovy, ne číslem chyby", async () => {
    requestLogin();
    createConnection.mockRejectedValue("ERR_CANNOT_CONNECT");
    await expect(connectHass(app)).rejects.toThrow("neodpovídá");
  });
});

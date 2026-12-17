import type { HassEntity } from "home-assistant-js-websocket";
import { describe, expect, it } from "vitest";
import { formatMediaTime, mediaInfo, mediaPictureUrl, mediaPosition, mediaSubtitle } from "./media";

const ent = (state: string, attributes: Record<string, unknown> = {}): HassEntity => ({
  entity_id: "media_player.tv",
  state,
  attributes,
  last_changed: "",
  last_updated: "",
  context: { id: "", parent_id: null, user_id: null },
});

describe("přehrávač", () => {
  it("čte skladbu, hlasitost a co přehrávač umí (Google Cast se Spotify)", () => {
    const m = mediaInfo(
      ent("paused", {
        media_title: "Soprano",
        media_artist: "Kapela",
        app_name: "Spotify",
        volume_level: 0.16,
        supported_features: 152511,
        entity_picture: "https://i.scdn.co/image/x",
      }),
      "http://ha:8123",
    );
    expect(m).toMatchObject({ active: true, playing: false, title: "Soprano", artist: "Kapela", app: "Spotify", volume: 16, picture: "https://i.scdn.co/image/x" });
    expect(m.can).toEqual({ playPause: true, next: true, previous: true, volume: true, mute: true, seek: true });
  });

  it("bez skladby není aktivní, nedostupný nic neumí", () => {
    expect(mediaInfo(ent("idle", { supported_features: 152511 }), "").active).toBe(false);
    const off = mediaInfo(undefined, "");
    expect(off.state).toBe("unavailable");
    expect(off.can.playPause).toBe(false);
  });

  it("relativní obal doplní o adresu HA", () => {
    expect(mediaPictureUrl("/api/media_player_proxy/media_player.tv?token=a", "http://ha:8123")).toBe("http://ha:8123/api/media_player_proxy/media_player.tv?token=a");
    expect(mediaPictureUrl("/api/x", "")).toBeUndefined();
    expect(mediaPictureUrl("data:image/svg+xml,<svg/>", "")).toBe("data:image/svg+xml,<svg/>");
    expect(mediaPictureUrl(null, "http://ha")).toBeUndefined();
  });

  it("pozici během přehrávání dopočítá, pozastavenou nechá, délku nepřeleze", () => {
    const at = "2026-12-17T10:00:00Z";
    const t = Date.parse(at);
    const a = { media_position: 30, media_position_updated_at: at, media_duration: 200 };
    expect(mediaPosition(ent("playing", a), t + 12_000)).toBe(42);
    expect(mediaPosition(ent("paused", a), t + 12_000)).toBe(30);
    expect(mediaPosition(ent("playing", a), t + 999_000)).toBe(200);
    expect(mediaPosition(ent("playing", {}), t)).toBeUndefined();
  });

  it("formát času skladby", () => {
    expect(formatMediaTime(187)).toBe("3:07");
    expect(formatMediaTime(3723)).toBe("1:02:03");
    expect(formatMediaTime(undefined)).toBe("–:––");
  });

  it("podtitulek: interpret a aplikace", () => {
    expect(mediaSubtitle(mediaInfo(ent("playing", { media_title: "X", media_artist: "A", app_name: "Spotify" }), ""))).toBe("A · Spotify");
  });
});

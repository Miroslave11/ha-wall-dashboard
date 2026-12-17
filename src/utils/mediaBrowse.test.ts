import { describe, expect, it } from "vitest";
import type { HassEntity } from "home-assistant-js-websocket";
import { enqueueMessage, groupMediaResults, isMediaContainer, librarySections, parseMediaNode, parseQueue, playNowMode, queueItems } from "./mediaBrowse";
import { MEDIA_FEATURE, mediaHas, pickMediaEntity } from "./media";

const raw = (title: string, cls: string, id: string, extra: Record<string, unknown> = {}) => ({
  title,
  media_class: cls,
  media_content_type: "music",
  media_content_id: id,
  can_play: true,
  can_expand: cls !== "track",
  thumbnail: null,
  ...extra,
});

describe("parseMediaNode", () => {
  it("převede BrowseMedia z HA včetně dětí", () => {
    const n = parseMediaNode({ ...raw("Album", "album", "library://album/1", { thumbnail: "http://ma/img.jpg" }), children: [raw("Skladba", "track", "library://track/2")] });
    expect(n).toMatchObject({ title: "Album", mediaClass: "album", contentId: "library://album/1", canPlay: true, canExpand: true, thumbnail: "http://ma/img.jpg" });
    expect(n.children?.[0]).toMatchObject({ title: "Skladba", mediaClass: "track", canExpand: false });
    expect(n.children?.[0].thumbnail).toBeUndefined();
    expect(parseMediaNode(null)).toMatchObject({ title: "", mediaClass: "directory", contentId: "" });
  });
});

describe("librarySections", () => {
  it("vybere oddíly Music Assistantu česky a v pořadí, bez jiných zdrojů HA", () => {
    const root = parseMediaNode({
      title: "Music Assistant",
      media_class: "directory",
      media_content_id: "",
      can_expand: true,
      children: [
        { title: "Artists", media_class: "directory", media_content_id: "artists", can_expand: true },
        { title: "Albums", media_class: "directory", media_content_id: "albums", can_expand: true },
        { title: "Playlists", media_class: "directory", media_content_id: "playlists", can_expand: true },
        { title: "Camera", media_class: "app", media_content_id: "media-source://camera", can_expand: true },
      ],
    });
    expect(librarySections(root).map((n) => n.title)).toEqual(["Playlisty", "Alba", "Interpreti"]);
  });

  it("u jiného přehrávače nechá složky, které nejsou media-source", () => {
    const root = parseMediaNode({
      children: [
        { title: "Oblíbené", media_class: "directory", media_content_id: "fav", can_expand: true },
        { title: "Camera", media_class: "app", media_content_id: "media-source://camera", can_expand: true },
      ],
    });
    expect(librarySections(root).map((n) => n.title)).toEqual(["Oblíbené"]);
  });
});

describe("výsledky hledání a akce", () => {
  const nodes = [raw("A", "artist", "a"), raw("T", "track", "t"), raw("L", "album", "l"), raw("R", "radio", "r"), raw("P", "playlist", "p")].map(parseMediaNode);

  it("seskupí výsledky: Skladby, Alba, Interpreti, Playlisty, Ostatní", () => {
    expect(groupMediaResults(nodes).map((g) => [g.label, g.items.map((n) => n.title)])).toEqual([
      ["Skladby", ["T"]],
      ["Alba", ["L"]],
      ["Interpreti", ["A"]],
      ["Playlisty", ["P"]],
      ["Ostatní", ["R"]],
    ]);
    expect(groupMediaResults([])).toEqual([]);
  });

  it("album hraje místo fronty, skladba hned bez smazání fronty", () => {
    const [artist, track, album] = nodes;
    expect(isMediaContainer(album)).toBe(true);
    expect(isMediaContainer(track)).toBe(false);
    expect(playNowMode(album)).toBe("replace");
    expect(playNowMode(artist)).toBe("replace");
    expect(playNowMode(track)).toBe("play");
    expect(enqueueMessage("next", "X")).toBe("Jako další: X");
    expect(enqueueMessage("add", "X")).toBe("Přidáno do fronty: X");
    expect(enqueueMessage("replace", "X")).toBe("Hraje: X");
  });
});

describe("fronta Music Assistantu", () => {
  const item = (id: string, name: string) => ({
    queue_item_id: id,
    name: `Interpret - ${name}`,
    duration: 200,
    media_item: { media_type: "track", uri: `library://track/${id}`, name, artists: [{ name: "Interpret" }, { name: "Host" }], album: { name: "Album" }, image: "http://ma/i.jpg" },
  });
  const queue = { queue_id: "q", active: true, items: 12, current_index: 3, shuffle_enabled: true, repeat_mode: "off", current_item: item("1", "Teď"), next_item: item("2", "Potom") };

  it("přečte odpověď podle entity i bez obalu", () => {
    const q = parseQueue({ "media_player.ma": queue }, "media_player.ma");
    expect(q).toMatchObject({ count: 12, currentIndex: 3, shuffle: true, repeat: "off" });
    expect(q?.current).toEqual({ id: "1", title: "Teď", artist: "Interpret, Host", album: "Album", image: "http://ma/i.jpg", duration: 200 });
    expect(q?.upcoming.map((t) => t.title)).toEqual(["Potom"]);
    expect(parseQueue(queue, "media_player.ma")?.count).toBe(12);
    expect(parseQueue({}, "media_player.ma")).toBeUndefined();
  });

  it("seznam dalších skladeb z queue_items", () => {
    const rawList = { "media_player.ma": { ...queue, queue_items: [item("2", "Potom"), item("3", "Pak")] } };
    expect(queueItems(rawList, "media_player.ma")?.map((t) => t.title)).toEqual(["Potom", "Pak"]);
    expect(parseQueue(rawList, "media_player.ma")?.upcoming).toHaveLength(2);
    expect(queueItems({ "media_player.ma": queue }, "media_player.ma")).toBeUndefined();
  });
});

describe("výběr přehrávače", () => {
  const ent = (state: string, title?: string, features = 0) =>
    ({ entity_id: "x", state, attributes: { media_title: title, supported_features: features }, context: { id: "", parent_id: null, user_id: null }, last_changed: "", last_updated: "" }) as HassEntity;

  it("hudbu z Music Assistantu ovládá jeho přehrávač, jinak televize", () => {
    expect(pickMediaEntity("tv", ent("playing", "Spotify"), "ma", ent("idle"))).toBe("tv");
    expect(pickMediaEntity("tv", ent("playing", "MA skladba"), "ma", ent("playing", "MA skladba"))).toBe("ma");
    expect(pickMediaEntity("tv", ent("off"), "ma", ent("paused", "Pauza"))).toBe("ma");
    // na televizi hraje Spotify a Music Assistant je jen pozastavený → televize
    expect(pickMediaEntity("tv", ent("playing", "Spotify"), "ma", ent("paused", "Stará"))).toBe("tv");
    expect(pickMediaEntity("tv", ent("playing", "X"), undefined, undefined)).toBe("tv");
  });

  it("pozná funkce přehrávače", () => {
    expect(mediaHas(ent("idle", undefined, 8320575), MEDIA_FEATURE.SEARCH_MEDIA)).toBe(true);
    expect(mediaHas(ent("idle", undefined, 152511), MEDIA_FEATURE.SEARCH_MEDIA)).toBe(false);
    expect(mediaHas(ent("idle", undefined, 152511), MEDIA_FEATURE.BROWSE_MEDIA)).toBe(true);
    expect(mediaHas(undefined, MEDIA_FEATURE.BROWSE_MEDIA)).toBe(false);
  });
});

import type { MediaPlaylist } from "../config/types";
import type { MediaNode } from "./types";

/**
 * Vymyšlená hudební knihovna pro demo (jako Music Assistant): interpreti, alba, skladby a playlisty,
 * procházení (`browse`), hledání (`search`) a převod položky na skladby k přehrání (`resolve`).
 * Obaly jsou SVG obrázky, takže demo funguje i bez internetu.
 */

export interface DemoTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  /** Délka v sekundách. */
  duration: number;
  cover: string;
}

interface DemoAlbum {
  id: string;
  title: string;
  artist: string;
  cover: string;
  tracks: DemoTrack[];
}

interface DemoArtist {
  id: string;
  name: string;
  cover: string;
  albums: DemoAlbum[];
}

interface DemoPlaylist {
  id: string;
  name: string;
  /** Odkaz z configu (`media.playlists[].uri`), pod kterým se playlist v demu taky pustí. */
  uri?: string;
  cover: string;
  tracks: DemoTrack[];
}

/** Interpret → alba (název, barvy obalu, skladby s délkou v s). První skladby alb jsou úvodní fronta dema. */
const LIBRARY: Array<[artist: string, colors: [string, string], albums: Array<[title: string, c1: string, c2: string, tracks: Array<[string, number]>]>]> = [
  [
    "Modrá hodina",
    ["#3b5bdb", "#15aabf"],
    [
      ["Město po půlnoci", "#3b5bdb", "#a855f7", [["Noční tramvaj", 214], ["Neonové světlo", 189], ["Prázdná náměstí", 233]]],
      ["Ranní mlha", "#5c7cfa", "#99e9f2", [["Nad řekou", 201], ["Šedé ráno", 176]]],
    ],
  ],
  ["Jarní vítr", ["#0ca678", "#82c91e"], [["Pražské ulice", "#0ca678", "#fab005", [["Pod Petřínem", 187], ["Malá Strana", 205], ["Na Kampě", 168]]]]],
  ["Trio Lucerna", ["#e8590c", "#fcc419"], [["Neděle doma", "#e8590c", "#f783ac", [["Ranní káva", 241], ["Oběd u babičky", 197], ["Odpolední čaj", 222]]]]],
  ["Severní nádraží", ["#1098ad", "#7048e8"], [["Koleje", "#1098ad", "#364fc7", [["Poslední vlak", 198], ["Výpravčí", 183], ["Peron 3", 215]]]]],
];

/** Barevný čtverec s motivem: deska (album, skladba), postava (interpret) nebo řádky (playlist). */
function cover(c1: string, c2: string, motif: "disc" | "person" | "list"): string {
  const shapes = {
    disc: `<circle cx="60" cy="60" r="26" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3"/><circle cx="60" cy="60" r="5" fill="#fff" fill-opacity=".7"/>`,
    person: `<circle cx="60" cy="50" r="16" fill="#fff" fill-opacity=".55"/><path d="M30 96a30 30 0 0 1 60 0" fill="#fff" fill-opacity=".55"/>`,
    list: `<path d="M34 44h52M34 60h52M34 76h34" stroke="#fff" stroke-opacity=".6" stroke-width="6" stroke-linecap="round"/>`,
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="120" height="120" fill="url(#g)"/>${shapes[motif]}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** Složka v kořeni procházení (jako u Music Assistantu: obsah `music_assistant`). */
const dir = (title: string, contentId: string, children?: MediaNode[]): MediaNode => ({
  title,
  mediaClass: "directory",
  contentId,
  contentType: "music_assistant",
  canPlay: false,
  canExpand: true,
  ...(children ? { children } : {}),
});

export class DemoMusicLibrary {
  readonly tracks: DemoTrack[] = [];
  readonly albums: DemoAlbum[] = [];
  readonly artists: DemoArtist[] = [];
  readonly playlists: DemoPlaylist[] = [];

  constructor(favorites: MediaPlaylist[] = []) {
    for (const [name, [a1, a2], albums] of LIBRARY) {
      const artist: DemoArtist = { id: `demo://artist/${this.artists.length + 1}`, name, cover: cover(a1, a2, "person"), albums: [] };
      for (const [title, c1, c2, tracks] of albums) {
        const album: DemoAlbum = { id: `demo://album/${this.albums.length + 1}`, title, artist: name, cover: cover(c1, c2, "disc"), tracks: [] };
        for (const [t, duration] of tracks) {
          const track = { id: `demo://track/${this.tracks.length + 1}`, title: t, artist: name, album: title, duration, cover: album.cover };
          album.tracks.push(track);
          this.tracks.push(track);
        }
        artist.albums.push(album);
        this.albums.push(album);
      }
      this.artists.push(artist);
    }
    // playlisty: oblíbené z configu (každý jiný výběr skladeb) a „Oblíbené skladby“
    const pick = (start: number) => Array.from({ length: 6 }, (_, k) => this.tracks[(start + k * 3) % this.tracks.length]);
    const colors: Array<[string, string]> = [["#f76707", "#d6336c"], ["#7048e8", "#1c7ed6"], ["#2b8a3e", "#66a80f"], ["#c2255c", "#7950f2"]];
    const all = [...favorites.map((p) => ({ name: p.name, uri: p.uri })), { name: "Oblíbené skladby", uri: undefined }];
    all.forEach((p, i) => {
      const [c1, c2] = colors[i % colors.length];
      this.playlists.push({ id: `demo://playlist/${i + 1}`, name: p.name, uri: p.uri, cover: cover(c1, c2, "list"), tracks: pick(i * 2 + 1) });
    });
  }

  /** Úvodní fronta: první skladba každého interpreta. */
  initialQueue(): DemoTrack[] {
    return this.artists.map((a) => a.albums[0].tracks[0]);
  }

  private trackNode(t: DemoTrack, withArtist: boolean): MediaNode {
    return {
      title: withArtist ? `${t.artist} - ${t.title}` : t.title,
      mediaClass: "track",
      contentId: t.id,
      contentType: "music",
      canPlay: true,
      canExpand: false,
      thumbnail: t.cover,
    };
  }

  private node(n: DemoAlbum | DemoArtist | DemoPlaylist): MediaNode {
    const mediaClass = n.id.startsWith("demo://album") ? "album" : n.id.startsWith("demo://artist") ? "artist" : "playlist";
    const title = "title" in n ? `${n.artist} - ${n.title}` : n.name;
    return { title, mediaClass, contentId: n.id, contentType: "music", canPlay: true, canExpand: true, thumbnail: n.cover };
  }

  /** Procházení jako `media_player/browse_media`: kořen, oddíly knihovny, interpret, album, playlist. */
  browse(contentId?: string): MediaNode | undefined {
    if (!contentId) {
      return {
        ...dir("Music Assistant", "", [
          dir("Artists", "artists"),
          dir("Albums", "albums"),
          dir("Tracks", "tracks"),
          dir("Playlists", "playlists"),
          dir("Radio stations", "radio"),
          // v HA se v kořeni objeví i jiné zdroje médií; dashboard je vynechá
          { title: "Camera", mediaClass: "app", contentId: "media-source://camera", contentType: "app", canPlay: false, canExpand: true },
        ]),
      };
    }
    const sections: Record<string, () => MediaNode[]> = {
      artists: () => this.artists.map((a) => this.node(a)),
      albums: () => this.albums.map((a) => this.node(a)),
      tracks: () => this.tracks.map((t) => this.trackNode(t, true)),
      playlists: () => this.playlists.map((p) => this.node(p)),
      radio: () => [],
    };
    if (sections[contentId]) return dir(contentId, contentId, sections[contentId]());
    const artist = this.artists.find((a) => a.id === contentId);
    if (artist) return { ...this.node(artist), children: artist.albums.map((a) => this.node(a)) };
    const album = this.albums.find((a) => a.id === contentId);
    if (album) return { ...this.node(album), children: album.tracks.map((t) => this.trackNode(t, false)) };
    const playlist = this.playlists.find((p) => p.id === contentId);
    if (playlist) return { ...this.node(playlist), children: playlist.tracks.map((t) => this.trackNode(t, true)) };
    return undefined;
  }

  /** Hledání jako `media_player/search_media`: podle názvu (u skladeb i interpreta), bez diakritiky a velikosti písmen. */
  search(query: string): MediaNode[] {
    const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    const q = norm(query.trim());
    if (!q) return [];
    const hit = (...s: string[]) => s.some((x) => norm(x).includes(q));
    return [
      ...this.artists.filter((a) => hit(a.name)).map((a) => this.node(a)),
      ...this.albums.filter((a) => hit(a.title, a.artist)).map((a) => this.node(a)),
      ...this.tracks.filter((t) => hit(t.title, t.artist)).map((t) => this.trackNode(t, true)),
      ...this.playlists.filter((p) => hit(p.name)).map((p) => this.node(p)),
    ];
  }

  /** Skladby k přehrání pro položku (skladba, album, interpret, playlist nebo odkaz playlistu z configu). */
  resolve(contentId: string): { tracks: DemoTrack[]; playlist?: string } {
    const id = contentId.trim();
    const track = this.tracks.find((t) => t.id === id);
    if (track) return { tracks: [track] };
    const album = this.albums.find((a) => a.id === id);
    if (album) return { tracks: album.tracks };
    const artist = this.artists.find((a) => a.id === id);
    if (artist) return { tracks: artist.albums.flatMap((a) => a.tracks) };
    const playlist = this.playlists.find((p) => p.id === id || p.uri === id || p.name === id);
    if (playlist) return { tracks: playlist.tracks, playlist: playlist.name };
    return { tracks: [] };
  }
}

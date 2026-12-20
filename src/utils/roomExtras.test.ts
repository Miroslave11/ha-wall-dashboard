import { describe, expect, it } from "vitest";
import type { RoomConfig } from "../config/types";
import { attachFileExtras, clampToRoom, newProjector, planProjector, planTree, roomAt } from "./roomExtras";

const room = (id: string, x: number, y: number, w = 100, h = 100): RoomConfig => ({ id, name: id, x, y, w, h, lights: [] });
const rooms = [room("a", 0, 0), room("b", 100, 0)];
const tree = { entity: "switch.strom", x: 150, y: 50 };
const pj = { entity: "switch.tv", x: 190, y: 50, screen: { x1: 196, y1: 20, x2: 196, y2: 80 } };

describe("roomExtras", () => {
  it("roomAt vybere místnost, ve které bod leží, jinak nejbližší", () => {
    expect(roomAt(rooms, 150, 50)?.id).toBe("b");
    expect(roomAt(rooms, -40, 50)?.id).toBe("a");
  });

  it("attachFileExtras převede stromek a televizi ze souboru do místnosti", () => {
    const r = attachFileExtras(rooms, { tree, projector: pj });
    expect(r.rooms[1].tree).toEqual(tree);
    expect(r.rooms[1].projector).toEqual(pj);
    expect(r.tree).toBeUndefined();
    expect(rooms[1].tree).toBeUndefined();
  });

  it("attachFileExtras nepřepíše to, co už místnost má", () => {
    const own = { ...rooms[0], tree: { entity: "switch.jiny", x: 10, y: 10 } };
    const r = attachFileExtras([own, rooms[1]], { tree });
    expect(r.rooms[0].tree?.entity).toBe("switch.jiny");
    expect(r.rooms[1].tree).toBeUndefined();
  });

  it("planTree a planProjector: místnost má přednost před souborem", () => {
    expect(planTree({ rooms, tree })?.entity).toBe("switch.strom");
    expect(planTree({ rooms: [{ ...rooms[0], tree: { entity: "switch.x", x: 1, y: 1 } }] , tree })?.entity).toBe("switch.x");
    expect(planProjector({ rooms })).toBeUndefined();
  });

  it("clampToRoom drží bod uvnitř místnosti", () => {
    expect(clampToRoom(rooms[1], 500, -20)).toEqual({ x: 194, y: 6 });
  });

  it("newProjector dá obrazovku k pravé stěně a ikonu před ni", () => {
    const p = newProjector(room("c", 300, 0, 340, 300), "switch.tv");
    expect(p.screen.x1).toBe(p.screen.x2);
    expect(p.screen.x1).toBeGreaterThan(p.x);
    expect(p.x).toBeGreaterThan(300);
  });
});

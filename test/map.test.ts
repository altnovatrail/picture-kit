import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import type { Kind } from "../src/kind.ts";
import { map } from "../src/kinds/map.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { uses } from "./uses.ts";

/** checked lists the problems a kind finds in a scene. */
function checked(kind: Kind, scene: Obj): string[] {
  const problems: string[] = [];
  kind.check(scene, problems);
  return problems;
}

/** drawn checks a scene, asserts it passes, and gives its markup and size. */
function drawn(kind: Kind, scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(kind, scene), []);
  const pen = new Pen();
  const size = kind.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** parts counts the elements of a class in a picture. */
function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

const square: Obj = {
  kind: "map",
  places: [
    { id: "A", at: [0, 0], look: "place.house", label: "Ann" },
    { id: "B", at: [2, 0], look: "dot" },
    { id: "C", at: [2, 2] },
    { id: "D", at: [0, 2], look: "place.island", label: "Isle" },
  ],
  roads: [
    { from: "A", to: "B", label: "3 km" },
    { from: "B", to: "C", arrow: true },
    { from: "C", to: "D", label: "?" },
    { from: "D", to: "A" },
  ],
  route: ["A", "B", "C"],
};

test("a map draws every place and every road once", () => {
  const { svg } = drawn(map, square);
  assert.equal(parts(svg, "place"), 4);
  assert.equal(parts(svg, "road"), 4);
  assert.equal(parts(svg, "route"), 2);
  assert.equal(uses(svg, "1f3e0"), 1);
  assert.equal(uses(svg, "1f3dd"), 1);
  for (const k of [2, 5, 12]) {
    const places = Array.from({ length: k }, (_, i) => ({
      id: `P${i}`,
      at: [(i % 4) * 2, Math.floor(i / 4) * 2],
    }));
    const roads = places.slice(1).map((p, i) => ({ from: places[i]!.id, to: p.id }));
    const svg = drawn(map, { kind: "map", places, roads: roads.filter((_, i) => i % 4 !== 3) }).svg;
    assert.equal(parts(svg, "place"), k);
    assert.equal(parts(svg, "road"), roads.filter((_, i) => i % 4 !== 3).length);
  }
});

test("the examples pass and keep to their width", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/map.json"), "utf8"),
  ) as Obj[];
  assert.ok(scenes.length >= 8);
  for (const [i, s] of scenes.entries()) {
    const a = drawn(map, s);
    assert.ok(a.width <= 660, `example ${i + 1}: ${a.width} wide`);
    assert.equal(a.svg, drawn(map, structuredClone(s)).svg);
  }
});

test("roads must name known places, and every limit refuses with its path", () => {
  const with_ = (change: (s: Obj) => void): Obj => {
    const s = structuredClone(square);
    change(s);
    return s;
  };
  const roads = (s: Obj) => s.roads as Obj[];
  const places = (s: Obj) => s.places as Obj[];
  const cases: [Obj, string][] = [
    [
      with_((s) => {
        roads(s)[0]!.to = "Z";
      }),
      "roads[0].to: must name a place: A, B, C, D",
    ],
    [
      with_((s) => {
        roads(s)[1]!.from = 7;
      }),
      "roads[1].from: must name a place: A, B, C, D",
    ],
    [
      with_((s) => {
        roads(s).push({ from: "B", to: "A" });
      }),
      "roads[4]: another road joins B and A already",
    ],
    [
      with_((s) => {
        roads(s).push({ from: "B", to: "B" });
      }),
      "roads[4].to: a road joins two different places",
    ],
    [
      with_((s) => {
        places(s).push({ id: "E", at: [1, 0] });
      }),
      "roads[0]: passes over place E; move E or join through it with two roads",
    ],
    [
      with_((s) => {
        places(s).push({ id: "E", at: [2, 2] });
      }),
      "places[4].at: another place stands at 2, 2",
    ],
    [
      with_((s) => {
        places(s).push({ id: "A", at: [4, 4] });
      }),
      'places[4].id: "A" names another place too',
    ],
    [
      with_((s) => {
        places(s)[2]!.id = "Cave";
        roads(s)[1]!.to = "Cave";
        roads(s)[2]!.from = "Cave";
        s.route = undefined;
      }),
      "places[2].id: at most 3 characters",
    ],
    [
      with_((s) => {
        places(s)[2]!.label = "Cave";
      }),
      "places[2].label: at most 3 characters",
    ],
    [
      with_((s) => {
        places(s)[0]!.label = "Grandmother";
      }),
      "places[0].label: at most 10 characters",
    ],
    [
      with_((s) => {
        places(s)[0]!.at = [9, 0];
      }),
      "places[0].at[0]: must be from 0 to 8",
    ],
    [
      with_((s) => {
        places(s)[0]!.at = [0, 7];
      }),
      "places[0].at[1]: must be from 0 to 6",
    ],
    [
      with_((s) => {
        places(s)[0]!.look = "place.volcano";
      }),
      'places[0].look: "place.volcano" is not an object of the list',
    ],
    [
      with_((s) => {
        places(s)[0]!.color = "red";
      }),
      "places[0].color: only a circle has a colour",
    ],
    [
      with_((s) => {
        places(s)[2]!.color = "teal";
      }),
      "places[2].color: must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black",
    ],
    [
      with_((s) => {
        s.places = [places(s)[0]];
      }),
      "places: must hold at least 2",
    ],
    [
      with_((s) => {
        roads(s)[0]!.label = "1234 km";
      }),
      "roads[0].label: at most 6 characters",
    ],
    [
      with_((s) => {
        s.route = ["A", "C"];
      }),
      "route[1]: no road joins A and C",
    ],
    [
      with_((s) => {
        s.route = ["C", "B"];
      }),
      "route[1]: the road between C and B goes only from B",
    ],
    [
      with_((s) => {
        s.route = ["A", "Q"];
      }),
      "route[1]: must name a place",
    ],
    [
      with_((s) => {
        s.sea = "yes";
      }),
      "sea: must be true or false",
    ],
    [
      with_((s) => {
        s.rivers = [];
      }),
      "scene.rivers: not a member of this kind",
    ],
    [
      {
        kind: "map",
        places: [
          { id: "A", at: [0, 0] },
          { id: "B", at: [1, 0] },
          { id: "C", at: [8, 0] },
        ],
        roads: [{ from: "A", to: "B", label: "100 m" }],
      },
      "roads[0]: A and B stand too close for a road with a label",
    ],
  ];
  for (const [s, problem] of cases)
    assert.ok(
      checked(map, s).includes(problem),
      `${problem}\n got: ${checked(map, s).join(" | ")}`,
    );
});

test("the words name every place, road, distance and the route", () => {
  assert.equal(
    map.describe(square),
    "A map with 4 places: Ann (house), B, C, Isle (island). 4 roads: between Ann and B (3 km); from B to C, one way only; between C and Isle (?); between Isle and Ann. The highlighted way goes Ann – B – C.",
  );
});

test("labels: false leaves out the names beside dots and things, and the words keep them", () => {
  const named = drawn(map, square).svg;
  const { svg } = drawn(map, { ...square, labels: false });
  const shown = (picture: string) =>
    [...picture.matchAll(/>([^<>]+)<\/text>/g)].map((m) => m[1]).sort();
  assert.deepEqual(shown(named), ["3 km", "?", "Ann", "B", "C", "Isle"]);
  // The circle keeps the name it holds, and the roads their distances.
  assert.deepEqual(shown(svg), ["3 km", "?", "C"]);
  assert.equal(parts(svg, "place"), 4);
  assert.equal(map.describe({ ...square, labels: false }), map.describe(square));
  assert.deepEqual(drawn(map, { ...square, labels: true }).svg, named);
  assert.deepEqual(checked(map, { ...square, labels: "no" }), ["labels: must be true or false"]);
});

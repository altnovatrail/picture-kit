import assert from "node:assert/strict";
import { test } from "node:test";
import {
  freeOf,
  graphOf,
  gridOf,
  placesOf,
  type RoomsScene,
  rectOf,
  roomAt,
  rooms,
  shared,
} from "../src/kinds/rooms.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples, uses } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  rooms.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = rooms.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: walls, closed doors, exits, guards, counters, plans. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

const plan: Obj = {
  kind: "rooms",
  rooms: [
    { at: [0, 0], size: [2, 1], label: "A", guard: true },
    { at: [2, 0], label: "B" },
    { at: [0, 1], label: "C" },
    { at: [1, 1], size: [2, 1], label: "D", guard: true },
  ],
  doors: [
    { rooms: ["A", "B"] },
    { rooms: ["A", "C"] },
    { rooms: [0, 3] },
    { rooms: ["B", "D"], closed: true },
    { rooms: ["A"], side: "north" },
    { rooms: ["A"], side: "north" },
    { rooms: ["D"], side: "east" },
  ],
};

const slide: Obj = {
  kind: "rooms",
  rooms: [
    { at: [0, 0], label: "A", piece: "animal.cat", goal: 2 },
    { at: [1, 0], label: "B", piece: 2 },
    { at: [2, 0], label: "C", goal: "animal.cat" },
  ],
  doors: [{ rooms: ["A", "B"] }, { rooms: ["B", "C"] }],
};

function variant(base: Obj, change: (s: Obj) => void): Obj {
  const s = structuredClone(base);
  change(s);
  return s;
}

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("rooms") as Obj[];
  assert.ok(scenes.length >= 14);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("every closed door, door out, guard, piece and plan is drawn once", () => {
  const svg = paint(plan).svg;
  assert.equal(drawn(svg, "plan"), 1);
  assert.equal(drawn(svg, "goal"), 0);
  assert.equal(drawn(svg, "closed"), 1);
  assert.equal(drawn(svg, "exit"), 3);
  assert.equal(drawn(svg, "guard"), 2);
  for (const label of ["A", "B", "C", "D"]) assert.ok(svg.includes(`>${label}</text>`), label);
  const moves = paint(slide).svg;
  assert.equal(drawn(moves, "plan"), 1);
  assert.equal(drawn(moves, "goal"), 1);
  // The cat now and in the goal, and counter 2 in both plans.
  assert.equal(uses(moves, "1f408"), 2);
  assert.equal(drawn(moves, "counter"), 2);
  assert.ok(moves.includes(">now</text>") && moves.includes(">goal</text>"));
  // Three rooms in a row: the goal stands beside the plan; six in a row, below it.
  const wide = {
    ...slide,
    rooms: Array.from({ length: 6 }, (_, i) => ({
      at: [i, 0],
      label: "ABCDEF"[i],
      ...(i === 0 ? { piece: 1 } : {}),
      ...(i === 5 ? { goal: 1 } : {}),
    })),
    doors: [{ rooms: ["A", "B"] }],
  };
  const beside = paint(slide);
  const below = paint(wide);
  assert.ok(beside.width > 3 * 84 + 2 * 64 && beside.height < 300);
  assert.ok(below.width < 6 * 84 + 80 && below.height > 84 + 64 + 60);
});

test("a wall that two rooms share, the squares of a side open to the outside, and the doors' places", () => {
  const s = plan as unknown as RoomsScene;
  const rects = s.rooms.map((room) => rectOf(room));
  assert.deepEqual(rectOf(s.rooms[1]!), { c: 2, r: 0, w: 1, h: 1 });
  assert.deepEqual(shared(rects[0]!, rects[1]!), { upright: true, at: 2, from: 0, to: 1 });
  assert.deepEqual(shared(rects[0]!, rects[3]!), { upright: false, at: 1, from: 1, to: 2 });
  assert.deepEqual(shared(rects[3]!, rects[0]!), { upright: false, at: 1, from: 1, to: 2 });
  assert.deepEqual(shared(rects[1]!, rects[0]!), { upright: true, at: 2, from: 0, to: 1 });
  assert.equal(shared(rects[1]!, rects[2]!), undefined);
  assert.deepEqual(freeOf(rects, 0, "north"), [
    { x: 0.5, y: 0 },
    { x: 1.5, y: 0 },
  ]);
  assert.deepEqual(freeOf(rects, 0, "south"), []);
  assert.deepEqual(freeOf(rects, 3, "east"), [{ x: 3, y: 1.5 }]);
  assert.deepEqual(freeOf(rects, 2, "west"), [{ x: 0, y: 1.5 }]);
  assert.deepEqual(placesOf(s), [
    { x: 2, y: 0.5, upright: true },
    { x: 0.5, y: 1, upright: false },
    { x: 1.5, y: 1, upright: false },
    { x: 2.5, y: 1, upright: false },
    { x: 0.5, y: 0, upright: false },
    { x: 1.5, y: 0, upright: false },
    { x: 3, y: 1.5, upright: true },
  ]);
  // Two doors in one long wall stand a third and two thirds along it.
  const long = {
    kind: "rooms",
    rooms: [
      { at: [0, 0], size: [3, 1], label: "A" },
      { at: [0, 1], size: [3, 1], label: "B" },
    ],
    doors: [{ rooms: ["A", "B"] }, { rooms: ["B", "A"] }],
  } as RoomsScene;
  assert.deepEqual(placesOf(long), [
    { x: 1, y: 1, upright: false },
    { x: 2, y: 1, upright: false },
  ]);
  assert.deepEqual(graphOf(s).doors[4], { a: 0, b: 4, closed: false });
  assert.deepEqual(gridOf(s), { cols: 3, rows: 2 });
  assert.equal(roomAt(s.rooms, "D"), 3);
  assert.equal(roomAt(s.rooms, 2), 2);
  assert.equal(roomAt(s.rooms, 4), -1);
  assert.equal(roomAt(s.rooms, "Z"), -1);
});

test("the words say every room, door, piece, goal and guard, and never more", () => {
  assert.equal(
    rooms.describe(plan),
    "A floor plan of 4 rooms on a grid of 3 by 2 squares, each labelled in its top left corner. Room A takes row 1, columns 1 to 2. Room B takes the square in row 1, column 3. Room C takes the square in row 2, column 1. Room D takes row 2, columns 2 to 3. Open doors join A and B, A and C, and A and D. An open door leads out of D through its east wall. A closed door joins B and D. Two open doors lead out of A through its north wall. A guard stands in A and D; a guard watches the room it stands in and every room joined to it by an open door.",
  );
  assert.equal(
    rooms.describe(slide),
    "A floor plan of 3 rooms on a grid of 3 by 1 squares, each labelled in its top left corner. Each room is one square; from left to right, row 1 holds A, B and C. Open doors join A and B, and B and C. A piece may slide through an open door into an empty room. Now A holds a cat, B holds a counter numbered 2 and C is empty. The goal, drawn beside: A with a counter numbered 2, B empty and C with a cat.",
  );
  const one = { kind: "rooms", rooms: [{ at: [1, 0], label: "A" }] };
  assert.equal(
    rooms.describe(one),
    "A floor plan of one room on a grid of 2 by 1 squares, labelled in its top left corner. Room A takes the square in row 1, column 2. No doors are drawn.",
  );
  const shut = {
    ...slide,
    doors: [
      { rooms: ["A", "B"], closed: true },
      { rooms: ["B", "C"], closed: true },
      { rooms: ["C"], side: "east", closed: true },
      { rooms: ["A"], side: "west" },
      { rooms: ["A"], side: "north" },
    ],
  };
  assert.match(
    rooms.describe(shut),
    / Open doors lead out of A through its west wall and out of A through its north wall\. Closed doors join A and B, and B and C\. A closed door leads out of C through its east wall\. /,
  );
});

test("every limit refuses with its path", () => {
  const two = {
    kind: "rooms",
    rooms: [
      { at: [0, 0], label: "A" },
      { at: [1, 0], label: "B" },
    ],
  };
  const cases: [Obj, string][] = [
    [{ ...plan, colour: "red" }, "scene.colour: not a member of this kind"],
    [{ ...plan, rooms: [] }, "rooms: must hold at least 1"],
    [
      {
        ...two,
        rooms: Array.from({ length: 13 }, (_, i) => ({
          at: [i % 6, Math.floor(i / 6)],
          label: `R${i}`,
        })),
      },
      "rooms: must hold at most 12",
    ],
    [{ ...two, rooms: ["A"] }, 'rooms[0]: must be a room, as {"at": [0, 0], "label": "A"}'],
    [
      { ...two, rooms: [{ at: [0, 0], label: "A", colour: "red" }] },
      "rooms[0].colour: not a member of a room",
    ],
    [{ ...two, rooms: [{ at: [0], label: "A" }] }, "rooms[0].at: must hold at least 2"],
    [{ ...two, rooms: [{ at: [0, -1], label: "A" }] }, "rooms[0].at[1]: must be from 0 to 9"],
    [
      { ...two, rooms: [{ at: [0, 0], size: [0, 1], label: "A" }] },
      "rooms[0].size[0]: must be from 1 to 9",
    ],
    [
      { ...two, rooms: [{ at: [5, 0], size: [2, 1], label: "A" }] },
      "rooms[0]: reaches column 7; a plan holds 6 columns",
    ],
    [
      { ...two, rooms: [{ at: [0, 4], size: [1, 2], label: "A" }] },
      "rooms[0]: reaches row 6; a plan holds 5 rows",
    ],
    [{ ...two, rooms: [{ at: [0, 0], label: "Hall" }] }, "rooms[0].label: at most 2 characters"],
    [
      {
        ...two,
        rooms: [
          { at: [0, 0], label: "A" },
          { at: [1, 0], label: "A" },
        ],
      },
      'rooms[1].label: "A" names another room already',
    ],
    [
      { ...two, rooms: [{ at: [0, 0], label: "A", piece: 100 }] },
      "rooms[0].piece: must be an object of the list or a number from 1 to 99",
    ],
    [
      { ...two, rooms: [{ at: [0, 0], label: "A", goal: "toy.ball" }] },
      "rooms[0].goal: must be an object of the list or a number from 1 to 99",
    ],
    [
      { ...two, rooms: [{ at: [0, 0], label: "A", guard: false }] },
      "rooms[0].guard: must be true, or left out",
    ],
    [
      {
        ...two,
        rooms: [
          { at: [0, 0], size: [2, 2], label: "A" },
          { at: [1, 1], label: "B" },
        ],
      },
      "rooms[1]: overlaps rooms[0]",
    ],
    [
      variant(slide, (s) => ((s.rooms as Obj[])[2]!.piece = 3)),
      "rooms: every room holds a piece; leave one empty, for the pieces to move into",
    ],
    [
      variant(slide, (s) => ((s.rooms as Obj[])[2]!.goal = "animal.dog")),
      "rooms: the goal holds the plan's pieces, each as many times as the plan",
    ],
    [{ ...two, doors: [] }, "doors: must hold at least 1"],
    [
      { ...two, doors: ["A"] },
      'doors[0]: must be a door, as {"rooms": ["A", "B"]} or {"rooms": ["A"], "side": "west"}',
    ],
    [{ ...two, doors: [{ rooms: ["A", "B"], lock: 1 }] }, "doors[0].lock: not a member of a door"],
    [
      { ...two, doors: [{ rooms: ["A", "B"], closed: false }] },
      "doors[0].closed: must be true, or left out",
    ],
    [{ ...two, doors: [{ rooms: [] }] }, "doors[0].rooms: must hold at least 1"],
    [
      { ...two, doors: [{ rooms: ["A", "Z"] }] },
      "doors[0].rooms[1]: must be the label or the index of a room",
    ],
    [
      { ...two, doors: [{ rooms: ["A", true] }] },
      "doors[0].rooms[1]: must be the label or the index of a room",
    ],
    [
      { ...two, doors: [{ rooms: ["A", "B"], side: "north" }] },
      "doors[0].side: a door between two rooms has no side",
    ],
    [
      { ...two, doors: [{ rooms: ["A", "A"] }] },
      "doors[0].rooms: a door joins two different rooms",
    ],
    [
      {
        ...two,
        rooms: [
          { at: [0, 0], label: "A" },
          { at: [2, 0], label: "B" },
        ],
        doors: [{ rooms: ["A", "B"] }],
      },
      "doors[0]: rooms A and B share no wall",
    ],
    [
      { ...two, doors: [{ rooms: ["A"] }] },
      "doors[0].side: must be one of north, east, south, west",
    ],
    [
      { ...two, doors: [{ rooms: ["A"], side: "east" }] },
      "doors[0].side: the east side of room A has no wall to the outside",
    ],
    [
      { ...two, doors: [{ rooms: ["A", "B"] }, { rooms: ["B", "A"] }] },
      "doors[1]: rooms B and A share a wall of 1 square, which holds one door at most",
    ],
    [
      {
        kind: "rooms",
        rooms: [
          { at: [0, 0], size: [1, 2], label: "A" },
          { at: [1, 0], size: [1, 2], label: "B" },
        ],
        doors: [{ rooms: ["A", "B"] }, { rooms: ["A", "B"] }, { rooms: ["A", "B"] }],
      },
      "doors[2]: rooms A and B share a wall of 2 squares, which holds 2 doors at most",
    ],
    [
      {
        ...two,
        doors: [
          { rooms: ["A"], side: "north" },
          { rooms: ["A"], side: "north" },
        ],
      },
      "doors[1]: the north side of room A has 1 square to the outside, and holds a door on each at most",
    ],
    [
      {
        kind: "rooms",
        rooms: [{ at: [0, 0], size: [2, 1], label: "A" }],
        doors: [1, 2, 3].map(() => ({ rooms: ["A"], side: "south" })),
      },
      "doors[2]: the south side of room A has 2 squares to the outside, and holds a door on each at most",
    ],
  ];
  for (const [scene, problem] of cases)
    assert.ok(refuse(scene).includes(problem), `${problem}\n${refuse(scene).join("\n")}`);
  // The widest plan, six columns, with a goal of six columns below it, still fits in 640.
  const widest = {
    kind: "rooms",
    rooms: Array.from({ length: 12 }, (_, i) => ({
      at: [i % 6, Math.floor(i / 6) * 4],
      label: "ABCDEFGHIJKL"[i],
      ...(i === 0 ? { piece: 1 } : {}),
      ...(i === 11 ? { goal: 1 } : {}),
    })),
  };
  const drawnWidest = paint(widest);
  assert.ok(drawnWidest.width <= 640, `${drawnWidest.width}`);
});

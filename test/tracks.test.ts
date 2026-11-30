import assert from "node:assert/strict";
import { test } from "node:test";
import {
  endsOf,
  goalOf,
  joins,
  mergeOrder,
  mover,
  type TracksScene,
  tracks,
  yardOf,
} from "../src/kinds/tracks.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples, uses } from "./uses.ts";

function refuse(scene: unknown): string[] {
  const problems: string[] = [];
  tracks.check(scene as Obj, problems);
  return problems;
}

function paint(scene: unknown): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = tracks.draw(scene as Obj, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: wagons, engines, buffers, switches, cars, lanes. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

const gallery = examples("tracks") as TracksScene[];

/** A yard of three main tracks, a siding each way and a loop, a wagon on most. */
const yard: TracksScene = {
  kind: "tracks",
  tracks: [
    { label: "A", capacity: 2, items: [{ wagon: "1" }, { engine: "X" }] },
    { label: "B", capacity: 2, items: [] },
    { label: "C", capacity: 2, items: [{ wagon: "2", color: "red" }] },
    { label: "D", capacity: 1, items: [], siding: { at: 0, toward: "left", side: "up" } },
    { label: "E", capacity: 1, items: [], siding: { at: 1, toward: "right", side: "down" } },
    { label: "F", capacity: 1, items: [{ engine: "Y" }], loop: { over: 1, side: "up" } },
  ],
  goal: [
    { track: "A", items: [] },
    { track: "C", items: [{ engine: "Y" }, { wagon: "1" }] },
  ],
};

const queues: TracksScene = {
  kind: "tracks",
  style: "queues",
  lanes: [
    { label: "A", items: [{ car: "1" }, { car: "2", color: "white" }, { car: "3" }] },
    { label: "B", items: ["transport.bus", "transport.bicycle"] },
  ],
  takes: [2, 1],
};

/** A yard of eight wagons whose goal names every track, too long a strip to draw. */
const long: Obj = {
  kind: "tracks",
  tracks: [
    ...["A", "B", "C", "D"].map((label, k) => ({
      label,
      capacity: 2,
      items: [{ wagon: `${2 * k + 1}` }, { wagon: `${2 * k + 2}` }],
    })),
    ...["E", "F", "G"].map((label, at) => ({
      label,
      capacity: 1,
      items: [],
      siding: { at, toward: "left", side: at === 1 ? "down" : "up" },
    })),
  ],
  goal: ["A", "B", "C", "D", "E", "F", "G"].map((track, k) => ({
    track,
    items: k < 4 ? [{ wagon: `${2 * k + 2}` }, { wagon: `${2 * k + 1}` }] : [],
  })),
};

/** The same lanes, the longest letting out first. */
const longestFirst: TracksScene = {
  kind: "tracks",
  style: "queues",
  lanes: queues.lanes!,
  rule: "longest",
};

function variant(base: TracksScene, change: (s: TracksScene) => void): Obj {
  const s = structuredClone(base);
  change(s);
  return s as unknown as Obj;
}

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  assert.ok(gallery.length >= 17);
  for (const [i, scene] of gallery.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("a yard draws its tracks, switches, buffers, vehicles and goal", () => {
  const { svg, width, height } = paint(yard);
  assert.ok(width <= 640);
  assert.ok(height > 200);
  assert.equal(drawn(svg, "switch"), 2);
  assert.equal(drawn(svg, "buffer"), 4);
  assert.equal(drawn(svg, "wagon"), 2 + 1);
  assert.equal(drawn(svg, "engine"), 2 + 1);
  assert.equal(uses(svg, "1f682"), 3);
  assert.ok(svg.includes(">X</text>") && svg.includes(">Y</text>"));
  assert.ok(svg.includes(">Goal:</text>") && svg.includes(">empty</text>"));
  for (const label of ["A", "B", "C", "D", "E", "F"]) assert.ok(svg.includes(`>${label}</text>`));
  const one = paint({ kind: "tracks", tracks: [{ label: "A", capacity: 2, items: [] }] });
  assert.equal(drawn(one.svg, "switch"), 0);
  assert.equal(drawn(one.svg, "buffer"), 2);
});

test("queues draw each lane, its cars from the front, and what each lets out", () => {
  const { svg } = paint(queues);
  assert.equal(drawn(svg, "lane"), 2);
  assert.equal(drawn(svg, "car"), 5);
  assert.ok(svg.includes(">×2</text>") && svg.includes(">×1</text>"));
  assert.ok(svg.includes(">in turn</text>"));
  assert.equal(uses(svg, "1f68c"), 1);
  const longest = paint(longestFirst).svg;
  assert.ok(longest.includes(">longest lane first</text>"));
  assert.ok(!longest.includes("×"));
});

test("the ends of tracks meet at switches, a siding at its open end", () => {
  assert.deepEqual(endsOf(yard, 0), { right: { switch: 0, side: "left" } });
  assert.deepEqual(endsOf(yard, 3), { right: { switch: 0, side: "left" } });
  assert.deepEqual(endsOf(yard, 4), { left: { switch: 1, side: "right" } });
  assert.deepEqual(endsOf(yard, 5), {
    left: { switch: 0, side: "right" },
    right: { switch: 1, side: "left" },
  });
  assert.deepEqual(joins(yard, 0, "right"), [
    { track: 1, at: "left" },
    { track: 5, at: "left" },
  ]);
  assert.deepEqual(joins(yard, 3, "right"), [
    { track: 1, at: "left" },
    { track: 5, at: "left" },
  ]);
  assert.deepEqual(joins(yard, 0, "left"), []);
  assert.deepEqual(joins(yard, 2, "left"), [
    { track: 1, at: "right" },
    { track: 5, at: "right" },
  ]);
});

test("a move takes one wagon from an end, or an engine with what it pushes and pulls", () => {
  const plain: TracksScene = {
    kind: "tracks",
    tracks: [
      { label: "A", capacity: 2, items: [{ wagon: "1" }, { wagon: "2" }] },
      { label: "B", capacity: 1, items: [] },
    ],
  };
  assert.deepEqual(mover(plain)(yardOf(plain)), [[["w1"], ["w2"]]]);
  const pushing: TracksScene = {
    kind: "tracks",
    tracks: [
      { label: "A", capacity: 3, items: [{ wagon: "1" }, { engine: true }, { wagon: "2" }] },
      { label: "B", capacity: 3, items: [] },
    ],
  };
  assert.deepEqual(mover(pushing)(yardOf(pushing)), [
    [["w1"], ["e", "w2"]],
    [[], ["w1", "e", "w2"]],
  ]);
  const two: TracksScene = {
    kind: "tracks",
    tracks: [
      { label: "A", capacity: 3, items: [{ engine: "A" }, { engine: "B" }] },
      { label: "B", capacity: 1, items: [] },
    ],
  };
  assert.deepEqual(mover(two)(yardOf(two)), [[["eA"], ["eB"]]]);
  const full: TracksScene = {
    kind: "tracks",
    tracks: [
      { label: "A", capacity: 1, items: [{ wagon: "1" }] },
      { label: "B", capacity: 1, items: [{ wagon: "2" }] },
    ],
  };
  assert.deepEqual(mover(full)(yardOf(full)), []);
  assert.equal(goalOf(yard)(yardOf(yard)), false);
  assert.equal(goalOf(yard)([[], [], ["eY", "w1"], [], [], []]), true);
  assert.equal(goalOf(plain)(yardOf(plain)), true);
});

test("cars leave in turn, so many from a lane, or always from the longest lane", () => {
  assert.deepEqual(mergeOrder(queues), [
    [0, 0],
    [0, 1],
    [1, 0],
    [0, 2],
    [1, 1],
  ]);
  const empty: TracksScene = {
    kind: "tracks",
    style: "queues",
    lanes: [{ items: [{ car: "1" }] }, { items: [] }, { items: [{ car: "2" }, { car: "3" }] }],
  };
  assert.deepEqual(mergeOrder(empty), [
    [0, 0],
    [2, 0],
    [2, 1],
  ]);
  assert.deepEqual(mergeOrder({ ...empty, rule: "longest" }), [
    [2, 0],
    [0, 0],
    [2, 1],
  ]);
});

test("the words say every track, its ends, room and vehicles, the move and the goal", () => {
  const words = tracks.describe(yard as unknown as Obj);
  for (const part of [
    "A railway yard: a main line of 3 tracks from left to right, A, B and C,",
    "Track A, on the main line, with room for 2: a buffer at its left end, its right end joining B and F; it holds, from left to right, wagon 1 and engine X.",
    "Track C, on the main line, with room for 2: its left end joining B and F, a buffer at its right end; it holds, from left to right, wagon 2 (red).",
    "Track D, a siding above the main line, with room for 1: a buffer at its left end, its right end joining B and F; it is empty.",
    "Track E, a siding below the main line,",
    "Track F, a loop above B, with room for 1: its left end joining A and D, its right end joining C and E;",
    "In a move, an engine drives through one switch",
    "The goal: track A is empty; track C holds, from left to right, engine Y and wagon 1.",
  ])
    assert.ok(words.includes(part), part);
  const one = tracks.describe({
    kind: "tracks",
    tracks: [{ label: "A", capacity: 2, items: [{ wagon: "1" }] }],
  });
  assert.ok(one.startsWith("A railway track, A, with a buffer at each end."));
  assert.ok(one.includes("In a move, the wagon at an end of a track goes through one switch"));
  assert.ok(!one.includes("goal"));
  assert.equal(
    tracks.describe(queues as unknown as Obj),
    "A road of 2 lanes, from the top, that merge into one on the right, the front of each queue nearest the merge. In lane A, from the front: car 1, car 2 (white) and car 3. In lane B, from the front: a bus and a bicycle. The lanes let cars out in turn, from the top, each as many at a time as its sign says: lane A 2 cars and lane B 1 car, an empty lane passed by.",
  );
  const plain = tracks.describe({
    kind: "tracks",
    style: "queues",
    lanes: [{ items: [{ car: "1" }] }, { items: [] }],
  });
  assert.ok(plain.includes("In lane 2, from the front: no car."));
  assert.ok(
    plain.endsWith(
      "The lanes let one car out each in turn, from the top, an empty lane passed by.",
    ),
  );
  const longest = tracks.describe(longestFirst as unknown as Obj);
  assert.ok(longest.endsWith("the upper of two with as many."));
});

test("the check refuses what cannot be drawn or would not make sense", () => {
  const rail = yard;
  const cases: [Obj, string][] = [
    [{ ...rail, style: "road" }, "style: must be one of rail, queues"],
    [{ ...rail, colour: "red" }, "scene.colour: not a member"],
    [{ ...rail, takes: [1] }, "scene.takes: belongs to the style queues"],
    [{ ...queues, goal: [] }, "scene.goal: belongs to the style rail"],
    [{ ...rail, tracks: [] }, "tracks: must hold at least 1"],
    [
      variant(rail, (s) => s.tracks!.splice(0, 3)),
      "tracks: the main line has from 1 to 4 tracks, not 0",
    ],
    [
      variant(rail, (s) => {
        (s.tracks as unknown[])[1] = 1;
      }),
      "tracks[1]: must be a track",
    ],
    [variant(rail, (s) => (s.tracks![0]!.label = "ABCD")), "tracks[0].label: at most 3"],
    [variant(rail, (s) => (s.tracks![1]!.label = "A")), "tracks[1].label: A names two tracks"],
    [variant(rail, (s) => (s.tracks![1]!.capacity = 7)), "tracks[1].capacity: must be from 1 to 6"],
    [variant(rail, (s) => (s.tracks![2]!.capacity = 0)), "tracks[2].capacity: must be from 1 to 6"],
    [
      variant(rail, (s) => s.tracks![0]!.items.push({ wagon: "3" })),
      "tracks[0].items: 3 vehicles do not fit in room for 2",
    ],
    [
      variant(rail, (s) => {
        (s.tracks![1]!.items as unknown[]).push({ wagon: "4", engine: true });
      }),
      'tracks[1].items[0]: must be a wagon, as {"wagon": "3"}, or an engine',
    ],
    [
      variant(rail, (s) => {
        (s.tracks![1]!.items as unknown[]).push({ engine: "XY", speed: 2 });
      }),
      "tracks[1].items[0].speed: not a member of an engine",
    ],
    [
      variant(rail, (s) => {
        (s.tracks![1]!.items as unknown[]).push({ engine: "XY" });
      }),
      "tracks[1].items[0].engine: at most 1 characters",
    ],
    [
      variant(rail, (s) => {
        (s.tracks![1]!.items as unknown[]).push({ wagon: "100" });
      }),
      "tracks[1].items[0].wagon: at most 2 characters",
    ],
    [
      variant(rail, (s) => {
        (s.tracks![1]!.items as unknown[]).push({ wagon: "4", color: "teal" });
      }),
      "tracks[1].items[0].color: must be a colour",
    ],
    [
      variant(rail, (s) => s.tracks![1]!.items.push({ wagon: "1" })),
      "tracks[1].items[0]: stands in the yard twice",
    ],
    [
      variant(rail, (s) => {
        s.tracks![3]!.loop = { over: 1, side: "down" };
      }),
      "tracks[3]: is a siding or a loop, not both",
    ],
    [
      variant(rail, (s) => {
        (s.tracks![3]!.siding as unknown) = 0;
      }),
      'tracks[3].siding: must be a siding, as {"at": 0',
    ],
    [
      variant(rail, (s) => {
        (s.tracks![5]!.loop as unknown) = 1;
      }),
      'tracks[5].loop: must be a loop, as {"over": 1',
    ],
    [
      variant(rail, (s) => (s.tracks![3]!.siding!.at = 2)),
      "tracks[3].siding.at: must be from 0 to 1",
    ],
    [
      variant(rail, (s) => {
        (s.tracks![3]!.siding as unknown as Obj).toward = "up";
      }),
      "tracks[3].siding.toward: must be one of left, right",
    ],
    [
      variant(rail, (s) => {
        (s.tracks![3]!.siding as unknown as Obj).side = "left";
      }),
      "tracks[3].siding.side: must be one of up, down",
    ],
    [
      variant(rail, (s) => (s.tracks![5]!.loop!.over = 0)),
      "tracks[5].loop.over: must be from 1 to 1",
    ],
    [
      variant(rail, (s) => {
        (s.tracks![5]!.loop as unknown as Obj).side = "left";
      }),
      "tracks[5].loop.side: must be one of up, down",
    ],
    [
      {
        kind: "tracks",
        tracks: [
          { label: "A", capacity: 1, items: [] },
          { label: "B", capacity: 1, items: [], siding: { at: 0, toward: "left", side: "up" } },
        ],
      },
      "tracks[1].siding: leaves a switch, and one main track has none",
    ],
    [
      {
        kind: "tracks",
        tracks: [
          { label: "A", capacity: 1, items: [] },
          { label: "B", capacity: 1, items: [] },
          { label: "C", capacity: 1, items: [], loop: { over: 1, side: "up" } },
        ],
      },
      "tracks[2].loop: runs beside a main track between two others; it needs 3",
    ],
    [
      variant(rail, (s) => {
        s.tracks![2]!.capacity = 6;
        s.tracks![2]!.items = ["1", "2", "3", "4", "5", "6"].map((w) => ({ wagon: `${w}0` }));
      }),
      "tracks: 9 vehicles stand in the yard; at most 8",
    ],
    [
      variant(rail, (s) => {
        s.tracks![0]!.items = [{ engine: true }];
      }),
      'tracks: with two engines, give each a letter, as {"engine": "A"}',
    ],
    [
      variant(rail, (s) => {
        for (const t of s.tracks!) t.capacity = 6;
      }),
      "tracks: the main line would be",
    ],
    [
      variant(rail, (s) => {
        s.tracks![3]!.siding!.toward = "right";
      }),
      "tracks[5]: would lie over track D; put it on the other side of the main line",
    ],
    [{ ...rail, goal: [] }, "goal: must hold at least 1"],
    [{ ...rail, goal: [1] }, "goal[0]: must be what a track holds"],
    [
      { ...rail, goal: [{ track: "Z", items: [] }] },
      "goal[0].track: must name a track: A, B, C, D, E, F",
    ],
    [
      {
        ...rail,
        goal: [
          { track: "B", items: [] },
          { track: "B", items: [] },
        ],
      },
      "goal[1].track: the goal names track B twice",
    ],
    [
      { ...rail, goal: [{ track: "D", items: [{ wagon: "1" }, { wagon: "2" }] }] },
      "goal[0].items: 2 vehicles do not fit on track D",
    ],
    [
      { ...rail, goal: [{ track: "B", items: [{ wagon: "9" }] }] },
      "goal[0].items[0]: is not in the yard",
    ],
    [
      { ...rail, goal: [{ track: "B", items: [{ wagon: "1" }, { wagon: "1" }] }] },
      "goal[0].items[1]: stands in the goal twice",
    ],
    [{ ...rail, goal: [{ track: "B", items: [{}] }] }, "goal[0].items[0]: must be a wagon"],
    [long, "goal: is too long to draw beneath the yard"],
    [{ ...queues, lanes: [{ items: [] }] }, "lanes: must hold at least 2"],
    [{ ...queues, lanes: [1, { items: [] }] }, "lanes[0]: must be a lane"],
    [
      { ...queues, takes: undefined, lanes: [{ items: [] }, { items: [] }] },
      "lanes: no car stands in any lane",
    ],
    [variant(queues, (s) => (s.lanes![0]!.label = "Left")), "lanes[0].label: at most 3 characters"],
    [
      variant(queues, (s) => {
        (s.lanes![0] as unknown as Obj).width = 2;
      }),
      "lanes[0].width: not a member of a lane",
    ],
    [
      variant(queues, (s) => s.lanes![1]!.items.push("animal.yeti")),
      "lanes[1].items[2]: must be a car",
    ],
    [
      variant(queues, (s) => s.lanes![1]!.items.push({ car: "1" })),
      "lanes[1].items[2]: 1 stands in the lanes twice",
    ],
    [
      variant(queues, (s) => s.lanes![1]!.items.push({ car: "4", color: "teal" as "red" })),
      "lanes[1].items[2].color: must be a colour",
    ],
    [
      variant(queues, (s) => s.lanes![1]!.items.push({ car: "" })),
      "lanes[1].items[2].car: must be a text",
    ],
    [{ ...queues, takes: [1] }, "takes: must hold at least 2"],
    [{ ...queues, takes: [1, 5] }, "takes[1]: must be from 1 to 4"],
    [{ ...queues, rule: "longest" }, "takes: the longest lane lets out one at a time"],
    [{ ...queues, takes: undefined, rule: "random" }, "rule: must be one of turns, longest"],
    [
      variant(longestFirst, (s) => {
        s.lanes![0]!.items = ["1", "2", "3", "4", "5", "6", "7", "8"].map((car) => ({
          car: `${car}0`,
        }));
      }),
      "lanes: the queues are too long to draw; use fewer cars in the longest lane",
    ],
  ];
  for (const [scene, problem] of cases) {
    const found = refuse(scene);
    assert.ok(
      found.some((p) => p.startsWith(problem)),
      `${problem}\n  got: ${found.join("\n  ")}`,
    );
  }
});

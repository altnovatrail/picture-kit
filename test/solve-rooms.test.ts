import assert from "node:assert/strict";
import { test } from "node:test";
import type { RoomsScene } from "../src/kinds/rooms.ts";
import { check, SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { type Option, unread, type Value } from "../src/solve/proof.ts";
import {
  fewestGuards,
  fewestToClose,
  mostStates,
  movesTo,
  type RoomsQuestion,
  roomsSolver,
  walkEnd,
} from "../src/solve/rooms.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("rooms") as RoomsScene[];
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("rooms", scene, question);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("rooms", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const texts = (...ts: string[]) => ts.map((text) => ({ text }));
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const told: Option = { undecided: true };

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, RoomsQuestion, Value][] = [
  [0, { ask: "walk-ends", from: "B" }, { text: "E" }],
  [1, { ask: "fewest-moves" }, { number: 3 }],
  [2, { ask: "reach", from: "A" }, { number: 3 }],
  [3, { ask: "fewest-close", from: "outside", to: "E" }, { number: 2 }],
  [4, { ask: "count-odd" }, { number: 2 }],
  [5, { ask: "unwatched" }, { number: 2 }],
  [6, { ask: "walk-possible" }, { truth: false }],
  [7, { ask: "fewest-moves" }, { number: 6 }],
  [8, { ask: "walk-ends", from: "outside" }, { text: "B" }],
  [9, { ask: "fewest-guards" }, { number: 3 }],
  [10, { ask: "fewest-close", from: "B", to: "H" }, { number: 3 }],
  [11, { ask: "goal-reachable" }, { truth: false }],
  [12, { ask: "fewest-moves" }, { number: 6 }],
  [13, { ask: "walk-ends", from: "B" }, { text: "D" }],
  [14, { ask: "reach", from: "B" }, { number: 5 }],
  [15, { ask: "fewest-guards" }, { number: 2 }],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value] of asked) {
    const proof = prove("rooms", gallery[i], question);
    assert.deepEqual(proof.proved && proof.answer, value, `scene ${i}`);
    assert.deepEqual(unread(roomsSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks: [number, Option[], number][] = [
    [0, [...texts("A", "C", "E", "F"), told], 2],
    [1, numbers(2, 3, 4, 5, 6), 1],
    [3, numbers(1, 2, 3, 4, 5), 1],
    [7, numbers(4, 5, 6, 7, 8), 2],
    [8, [...texts("A", "B", "D", "outside"), told], 1],
    [9, numbers(1, 2, 3, 4, 5), 2],
    [13, [...texts("A", "B", "D", "F"), told], 2],
    [14, numbers(3, 4, 5, 6, 7), 2],
  ];
  for (const [i, options, key] of tasks) {
    const task = { solver: "rooms", scene: gallery[i], question: asked[i]![1], options, key };
    for (const t of turns(task))
      assert.deepEqual(checkTask(t), [], `scene ${i}: ${JSON.stringify(t.options)}`);
  }
  const truth = {
    solver: "rooms",
    scene: gallery[11],
    question: { ask: "goal-reachable" },
    options: [{ truth: true }, { truth: false }],
    key: 1,
  };
  for (const t of turns(truth)) assert.deepEqual(checkTask(t), [], JSON.stringify(t.options));
});

// --- the answers against another way of finding them ----------------------------------------------

/** A small random number source, the same every run. */
function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

type Graph = { nodes: number; doors: { a: number; b: number }[] };

/** randomGraph joins 2 to 6 places by 1 to 7 doors, two doors sometimes joining the same two. */
function randomGraph(next: () => number): Graph {
  const nodes = 2 + Math.floor(next() * 5);
  const doors = Array.from({ length: 1 + Math.floor(next() * 7) }, () => {
    const a = Math.floor(next() * nodes);
    const b = (a + 1 + Math.floor(next() * (nodes - 1))) % nodes;
    return { a, b };
  });
  return { nodes, doors };
}

/** ends lists where a walk from a place through every door once ends, by trying every order of the doors. */
function ends(g: Graph, from: number): Set<number> {
  const out = new Set<number>();
  const used = g.doors.map(() => false);
  const walk = (at: number, left: number) => {
    if (left === 0) {
      out.add(at);
      return;
    }
    for (const [k, d] of g.doors.entries()) {
      if (used[k] || (d.a !== at && d.b !== at)) continue;
      used[k] = true;
      walk(d.a === at ? d.b : d.a, left - 1);
      used[k] = false;
    }
  };
  walk(from, g.doors.length);
  return out;
}

/** joined says whether a walk leads from one place to another through the doors not closed. */
function joined(g: Graph, closed: readonly boolean[], from: number, to: number): boolean {
  const seen = new Set([from]);
  const todo = [from];
  while (todo.length > 0) {
    const at = todo.pop()!;
    for (const [k, d] of g.doors.entries()) {
      const other = d.a === at ? d.b : d.a;
      if (closed[k] || (d.a !== at && d.b !== at) || seen.has(other)) continue;
      seen.add(other);
      todo.push(other);
    }
  }
  return seen.has(to);
}

/** fewestByTrying closes every set of doors, and counts the smallest that parts the two places. */
function fewestByTrying(g: Graph, from: number, to: number): number {
  let best = g.doors.length;
  for (let mask = 0; mask < 1 << g.doors.length; mask++) {
    const closed = g.doors.map((_, k) => ((mask >> k) & 1) === 1);
    const size = closed.filter((c) => c).length;
    if (size < best && !joined(g, closed, from, to)) best = size;
  }
  return best;
}

test("where a walk through every door ends, and the fewest doors to close, agree with trying every way", () => {
  const next = random(27);
  let walks = 0;
  for (let round = 0; round < 400; round++) {
    const g = randomGraph(next);
    const about = JSON.stringify(g);
    for (let from = 0; from < g.nodes; from++) {
      const found = ends(g, from);
      const end = walkEnd(g, from);
      if (end === undefined) assert.equal(found.size, 0, `${about} from ${from}`);
      else {
        walks++;
        assert.deepEqual([...found], [end], `${about} from ${from}`);
      }
      for (let to = 0; to < g.nodes; to++)
        if (to !== from)
          assert.equal(
            fewestToClose(g, from, to),
            fewestByTrying(g, from, to),
            `${about} from ${from} to ${to}`,
          );
    }
  }
  assert.ok(walks > 300, `${walks} walks found`);
});

/** A plan of six rooms of one square, 3 by 2, with doors between neighbours by chance. */
function randomPlan(next: () => number): RoomsScene {
  const rooms = Array.from({ length: 6 }, (_, i) => ({
    at: [i % 3, Math.floor(i / 3)] as [number, number],
    label: "ABCDEF"[i]!,
    ...(next() < 0.6 ? { piece: 1 + Math.floor(next() * 3) } : {}),
  }));
  const pairs = [
    [0, 1],
    [1, 2],
    [3, 4],
    [4, 5],
    [0, 3],
    [1, 4],
    [2, 5],
  ];
  const doors = pairs.flatMap(([a, b]) => (next() < 0.7 ? [{ rooms: [a!, b!] }] : []));
  return { kind: "rooms", rooms, doors } as RoomsScene;
}

type State = (number | undefined)[];

/** stepsOf lists the arrangements one move away: a piece sliding through an open door into an empty room. */
function stepsOf(s: RoomsScene, state: State): State[] {
  return (s.doors ?? []).flatMap((d) => {
    const [a, b] = d.rooms as [number, number];
    const [from, to] = state[a] === undefined ? [b, a] : [a, b];
    if (state[from] === undefined || state[to] !== undefined) return [];
    const moved = [...state];
    moved[to] = moved[from];
    moved[from] = undefined;
    return [moved];
  });
}

/** fewestByTrying tries every way of up to `most` moves, the shortest first. */
function movesByTrying(s: RoomsScene, goal: State, most: number): number | undefined {
  const same = (a: State, b: State) => a.every((p, i) => p === b[i]);
  const reach = (state: State, depth: number): boolean =>
    same(state, goal) || (depth > 0 && stepsOf(s, state).some((m) => reach(m, depth - 1)));
  const start = s.rooms.map((room) => room.piece as number | undefined);
  for (let depth = 0; depth <= most; depth++) if (reach(start, depth)) return depth;
  return undefined;
}

test("the fewest moves agree with trying every way of a few moves, and read the same backwards", () => {
  const next = random(5);
  let tried = 0;
  for (let round = 0; round < 200; round++) {
    const s = randomPlan(next);
    const start = s.rooms.map((room) => room.piece as number | undefined);
    if (!start.includes(undefined) || start.every((p) => p === undefined)) continue;
    let goal = start;
    const walked = Math.floor(next() * 5);
    for (let k = 0; k < walked; k++) {
      const steps = stepsOf(s, goal);
      if (steps.length > 0) goal = steps[Math.floor(next() * steps.length)]!;
    }
    const scene = {
      ...s,
      rooms: s.rooms.map((room, i) => ({
        ...room,
        ...(goal[i] === undefined ? {} : { goal: goal[i] }),
      })),
    } as RoomsScene;
    assert.deepEqual(check(scene), [], JSON.stringify(scene));
    tried++;
    const moves = movesTo(scene);
    assert.equal(moves, movesByTrying(scene, goal, walked), JSON.stringify(scene));
    const back = {
      ...scene,
      rooms: scene.rooms.map((room) => {
        const { piece, goal: aim, ...rest } = room;
        return {
          ...rest,
          ...(aim === undefined ? {} : { piece: aim }),
          ...(piece === undefined ? {} : { goal: piece }),
        };
      }),
    } as RoomsScene;
    assert.equal(movesTo(back), moves, JSON.stringify(scene));
  }
  assert.ok(tried > 100, `${tried} plans tried`);
});

// --- questions and their edges ---------------------------------------------------------------------

/** Twelve rooms, 4 by 3, every neighbour joined, eleven counters, and a goal that swaps two of them. */
function crowded(): RoomsScene {
  const rooms = Array.from({ length: 12 }, (_, i) => ({
    at: [i % 4, Math.floor(i / 4)] as [number, number],
    label: "ABCDEFGHIJKL"[i]!,
    ...(i < 11 ? { piece: i + 1, goal: i === 0 ? 2 : i === 1 ? 1 : i + 1 } : {}),
  }));
  const doors = rooms.flatMap((_, i) => [
    ...(i % 4 < 3 ? [{ rooms: [i, i + 1] }] : []),
    ...(i < 8 ? [{ rooms: [i, i + 4] }] : []),
  ]);
  return { kind: "rooms", rooms, doors } as RoomsScene;
}

test("the search of the pieces stops at its bound, and says so", () => {
  const scene = crowded();
  assert.deepEqual(check(scene), []);
  assert.equal(movesTo(scene), "capped");
  for (const ask of ["fewest-moves", "goal-reachable"]) {
    const proof = prove("rooms", scene, { ask });
    assert.equal(
      "why" in proof && proof.why,
      `the search met its bound of ${mostStates} arrangements`,
    );
  }
});

const hall = {
  kind: "rooms",
  rooms: [
    { at: [0, 0], label: "A", guard: true },
    { at: [1, 0], label: "B" },
    { at: [2, 0], label: "C" },
    { at: [0, 1], label: "D" },
  ],
  doors: [
    { rooms: ["A", "B"] },
    { rooms: ["B", "C"], closed: true },
    { rooms: ["A", "D"] },
    { rooms: ["C"], side: "east" },
    { rooms: ["D"], side: "south" },
  ],
};

test("walks, rooms reached, doors to close and guards: through the outside, never through a closed door", () => {
  // D and C lead out: from A the outside reaches C, though B's door to C is shut.
  assert.deepEqual(answer(hall, { ask: "reach", from: "A" }), { number: 3 });
  assert.deepEqual(answer(hall, { ask: "reach", from: "outside" }), { number: 4 });
  assert.deepEqual(answer(hall, { ask: "reach", from: 2 }), { number: 3 });
  // The open doors make a path B, A, D, outside, C: its ends are B and C.
  assert.deepEqual(answer(hall, { ask: "walk-ends", from: "C" }), { text: "B" });
  assert.deepEqual(answer(hall, { ask: "walk-possible", from: "B" }), { truth: true });
  assert.deepEqual(answer(hall, { ask: "walk-possible", from: "A" }), { truth: false });
  assert.deepEqual(answer(hall, { ask: "walk-possible" }), { truth: true });
  const none = prove("rooms", hall, { ask: "walk-ends", from: "A" });
  assert.equal(
    "why" in none && none.why,
    "no walk from there passes through every open door exactly once",
  );
  assert.deepEqual(answer(hall, { ask: "count-odd" }), { number: 2 });
  // Each of B and C hangs on the rest by one open door.
  assert.deepEqual(answer(hall, { ask: "fewest-close", from: "B", to: "outside" }), { number: 1 });
  assert.deepEqual(answer(hall, { ask: "fewest-close", from: "C", to: "B" }), { number: 1 });
  // The guard in A watches A, B and D, not C behind the shut door.
  assert.deepEqual(answer(hall, { ask: "unwatched" }), { number: 1 });
  assert.deepEqual(answer(hall, { ask: "fewest-guards" }), { number: 2 });
  assert.equal(fewestGuards(hall as unknown as RoomsScene), 2);
  // A room with no open door: no walk from it, nothing reached, nothing to close.
  const apart = { ...hall, doors: [...hall.doors.slice(0, 3)] };
  assert.equal(walkEnd({ nodes: 5, doors: [{ a: 0, b: 1 }] }, 3), undefined);
  assert.deepEqual(answer(apart, { ask: "reach", from: "C" }), { number: 0 });
  assert.deepEqual(answer(apart, { ask: "fewest-close", from: "C", to: "A" }), { number: 0 });
  // Doors that do not join up: no walk through all of them.
  const two = {
    ...apart,
    doors: [{ rooms: ["A", "B"] }, { rooms: ["C"], side: "north" }],
  };
  assert.deepEqual(answer(two, { ask: "walk-possible" }), { truth: false });
});

const swap = {
  kind: "rooms",
  rooms: [
    { at: [0, 0], label: "A", piece: "animal.cat", goal: "animal.dog" },
    { at: [1, 0], label: "B", piece: "animal.dog", goal: "animal.cat" },
    { at: [2, 0], label: "C" },
  ],
  doors: [{ rooms: ["A", "B"] }, { rooms: ["B", "C"] }],
};

test("pieces in a row cannot pass each other; round a ring with two rooms empty, they can", () => {
  assert.equal(movesTo(swap as unknown as RoomsScene), undefined);
  const stuck = prove("rooms", swap, { ask: "fewest-moves" });
  assert.equal("why" in stuck && stuck.why, "no moves bring the pieces to the goal");
  assert.deepEqual(answer(swap, { ask: "goal-reachable" }), { truth: false });
  const ring = {
    kind: "rooms",
    rooms: [
      { at: [0, 0], label: "A", piece: "animal.cat", goal: "animal.dog" },
      { at: [1, 0], label: "B", piece: "animal.dog", goal: "animal.cat" },
      { at: [0, 1], label: "C" },
      { at: [1, 1], label: "D", piece: 1, goal: 1 },
    ],
    doors: [
      { rooms: ["A", "B"] },
      { rooms: ["B", "D"] },
      { rooms: ["C", "D"] },
      { rooms: ["A", "C"] },
    ],
  };
  // Three pieces round a ring of four keep their order round it.
  assert.deepEqual(answer(ring, { ask: "goal-reachable" }), { truth: false });
  // Two pieces and two empty rooms: the cat waits in C while the dog passes.
  const roomy = {
    kind: "rooms",
    rooms: [
      { at: [0, 0], label: "A", piece: "animal.cat", goal: "animal.dog" },
      { at: [1, 0], label: "B", piece: "animal.dog", goal: "animal.cat" },
      { at: [0, 1], label: "C" },
      { at: [1, 1], label: "D" },
    ],
    doors: ring.doors,
  };
  assert.deepEqual(answer(roomy, { ask: "fewest-moves" }), { number: 4 });
  const same = { ...roomy, rooms: roomy.rooms.map((room) => ({ ...room, goal: room.piece })) };
  assert.deepEqual(answer(same, { ask: "fewest-moves" }), { number: 0 });
});

test("a question that the plan does not fit is refused, saying why", () => {
  const cases: [unknown, unknown, string[], unknown?][] = [
    [hall, "rooms", ['question: must be an object with ask, as {"ask": "fewest-moves"}']],
    [hall, { ask: "unwatched" }, ["givens: must be an object"], 3],
    [
      hall,
      { ask: "count-odd", from: "A" },
      ["question.from: not a member of a question count-odd"],
    ],
    [
      hall,
      { ask: "fewest-moves" },
      ["rooms: fewest-moves reads the goal of the pieces, and the plan shows none"],
    ],
    [
      swap,
      { ask: "walk-ends", from: "A", to: "B" },
      ["question.to: not a member of a question walk-ends"],
    ],
    [
      { ...hall, doors: undefined },
      { ask: "count-odd" },
      ["doors: count-odd reads the open doors, and the plan has none"],
    ],
    [
      { ...hall, doors: [{ rooms: ["A", "B"], closed: true }] },
      { ask: "reach", from: "A" },
      ["doors: reach reads the open doors, and the plan has none"],
    ],
    [swap, { ask: "unwatched" }, ["rooms: unwatched reads the guards, and no room holds one"]],
    [
      hall,
      { ask: "reach" },
      ['question.from: must be the label or the index of a room, or "outside"'],
    ],
    [
      hall,
      { ask: "walk-ends", from: "Z" },
      ['question.from: must be the label or the index of a room, or "outside"'],
    ],
    [
      hall,
      { ask: "walk-possible", from: true },
      ['question.from: must be the label or the index of a room, or "outside"'],
    ],
    [
      hall,
      { ask: "fewest-close", from: "A" },
      ['question.to: must be the label or the index of a room, or "outside"'],
    ],
    [
      hall,
      { ask: "fewest-close", from: "A", to: 0 },
      ["question.to: must be another place than question.from"],
    ],
  ];
  for (const [scene, question, problems, givens] of cases)
    assert.deepEqual(refused(scene, question, givens), problems, JSON.stringify(question));
});

test("a task with no scene is refused, and the facts are every room, piece, goal, guard and door", () => {
  assert.deepEqual(roomsSolver.check({ ask: "fewest-guards" }, undefined, undefined), [
    "scene: fewest-guards reads a scene of rooms, and the task has none",
  ]);
  assert.equal(roomsSolver.solve(undefined, { ask: "fewest-guards" }, {}).proved, false);
  assert.deepEqual(roomsSolver.facts(hall as unknown as RoomsScene), [
    "rooms[0].at",
    "rooms[0].guard",
    "rooms[1].at",
    "rooms[2].at",
    "rooms[3].at",
    "doors[0]",
    "doors[1]",
    "doors[2]",
    "doors[3]",
    "doors[4]",
  ]);
  assert.deepEqual(roomsSolver.facts(swap as unknown as RoomsScene).slice(0, 4), [
    "rooms[0].at",
    "rooms[0].piece",
    "rooms[0].goal",
    "rooms[1].at",
  ]);
  // A question of the doors reads no guard: the gate refuses a task whose plan draws one.
  const aside = {
    solver: "rooms",
    scene: hall,
    question: { ask: "count-odd" },
    options: numbers(0, 1, 2, 3, 4),
    key: 2,
  };
  assert.deepEqual(checkTask(aside), [
    "scene: rooms[0].guard is a fact the solver did not read; the task does not need it",
  ]);
});

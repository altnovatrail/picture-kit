import assert from "node:assert/strict";
import { test } from "node:test";
import type { StreetsScene } from "../src/kinds/streets.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { type StreetsQuestion, streetsSolver } from "../src/solve/streets.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("streets") as StreetsScene[];
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("streets", scene, question);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("streets", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const grid = (cols: number, rows: number, more: object = {}) => ({
  kind: "streets",
  cols,
  rows,
  places: [
    { at: [0, rows - 1], label: "A" },
    { at: [cols - 1, 0], label: "B" },
  ],
  ...more,
});

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, StreetsQuestion, number][] = [
  [0, { ask: "count-toward", from: "A", to: "B" }, 6],
  [1, { ask: "route-length" }, 8],
  [2, { ask: "route-gathers" }, 3],
  [3, { ask: "shortest-length", from: "A", to: "B" }, 5],
  [4, { ask: "count-shortest", from: "A", to: "B" }, 10],
  [5, { ask: "gathers-most", from: "A", to: "B" }, 4],
  [6, { ask: "count-readings", word: "CATS" }, 8],
  [7, { ask: "shortest-length", from: "H", to: "S", via: "T" }, 7],
  [8, { ask: "count-shortest", from: "A", to: "B" }, 14],
  [9, { ask: "count-readings" }, 6],
  [10, { ask: "longest-route", from: "A", to: "B" }, 11],
  [11, { ask: "count-gathering", from: "A", to: "B", count: 2 }, 4],
  [12, { ask: "count-toward", from: "A", to: "B" }, 11],
  [13, { ask: "count-shortest", from: "A", to: "B" }, 38],
  [14, { ask: "count-visit-all", from: "A", to: "B" }, 4],
  [15, { ask: "fewest-watchers" }, 6],
  [16, { ask: "gathers-most", from: "A", to: "B" }, 4],
  [17, { ask: "count-readings", word: "BEARS" }, 3],
  [18, { ask: "count-equidistant", of: ["A", "B"] }, 8],
  [19, { ask: "least-total", of: ["A", "B", "C"] }, 9],
  [20, { ask: "longest-route", from: "A", to: "B" }, 19],
  [21, { ask: "count-visit-all", from: "A", to: "B" }, 0],
  [22, { ask: "count-shortest", from: "A", to: "B" }, 34],
  [23, { ask: "count-readings", word: "ROTATOR" }, 20],
  [24, { ask: "route-length" }, 7],
  [25, { ask: "count-toward", from: "A", to: "B" }, 4],
  [26, { ask: "count-gathering", from: "A", to: "B", count: 1 }, 6],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, number] of asked) {
    const proof = prove("streets", gallery[i], question);
    assert.deepEqual(proof.proved && proof.answer, { number }, `scene ${i}`);
    assert.deepEqual(unread(streetsSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks = [
    [0, numbers(3, 4, 5, 6, 9), 3],
    [1, numbers(7, 8, 9, 10, 12), 1],
    [2, numbers(2, 3, 4, 5, 1), 1],
    [7, numbers(5, 6, 7, 8, 9), 2],
    [6, numbers(4, 6, 8, 10, 16), 2],
    [11, numbers(1, 2, 3, 4, 6), 3],
    [15, numbers(4, 5, 6, 7, 8), 2],
    [19, numbers(8, 9, 10, 11, 12), 1],
    [21, numbers(0, 1, 2, 3, 4), 0],
    [22, numbers(20, 30, 34, 35, 126), 2],
  ] as const;
  for (const [i, options, key] of tasks) {
    const task = { solver: "streets", scene: gallery[i], question: asked[i]![1], options, key };
    for (const turned of turns(task))
      assert.deepEqual(checkTask(turned), [], `scene ${i}: ${JSON.stringify(turned.options)}`);
  }
});

// --- the walks against a count of every walk ------------------------------------------------------

/** A small random number source, the same every run. */
function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

type At = [number, number];
type Grid = {
  kind: "streets";
  cols: number;
  rows: number;
  missing: [At, At][];
  closed: [At, At][];
  oneway: [At, At][];
  places: { at: At; label: string }[];
  things: { at: At | [At, At]; thing: string }[];
};

/** Every piece of street of a grid, the left or top end first. */
function piecesOf(cols: number, rows: number): [At, At][] {
  const all: [At, At][] = [];
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      if (x + 1 < cols)
        all.push([
          [x, y],
          [x + 1, y],
        ]);
      if (y + 1 < rows)
        all.push([
          [x, y],
          [x, y + 1],
        ]);
    }
  return all;
}

function randomGrid(next: () => number): Grid {
  const cols = 2 + Math.floor(next() * 3);
  const rows = 2 + Math.floor(next() * 3);
  const grid: Grid = {
    kind: "streets",
    cols,
    rows,
    missing: [],
    closed: [],
    oneway: [],
    places: [],
    things: [],
  };
  for (const [a, b] of piecesOf(cols, rows)) {
    const roll = next();
    if (roll < 0.12) grid.missing.push([a, b]);
    else if (roll < 0.2) grid.closed.push([a, b]);
    else if (roll < 0.3) grid.oneway.push(next() < 0.5 ? [a, b] : [b, a]);
    else if (roll < 0.45) grid.things.push({ at: [a, b], thing: "thing.coin" });
  }
  const spot = (): At => [Math.floor(next() * cols), Math.floor(next() * rows)];
  for (let k = 0; k < 3; k++) {
    const at = spot();
    if (!grid.things.some((t) => String(t.at) === String(at)))
      grid.things.push({ at, thing: "thing.coin" });
  }
  const a = spot();
  let b = spot();
  while (String(a) === String(b)) b = spot();
  grid.places = [
    { at: a, label: "A" },
    { at: b, label: "B" },
  ];
  return grid;
}

const same = (p: At, q: At) => p[0] === q[0] && p[1] === q[1];
const joins = (piece: [At, At], p: At, q: At) =>
  (same(piece[0], p) && same(piece[1], q)) || (same(piece[0], q) && same(piece[1], p));

/** Where one step from a crossing may go, read from the grid afresh. */
function stepsFrom(g: Grid, p: At): At[] {
  const out: At[] = [];
  for (const [dx, dy] of [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ]) {
    const q: At = [p[0] + dx!, p[1] + dy!];
    if (q[0] < 0 || q[1] < 0 || q[0] >= g.cols || q[1] >= g.rows) continue;
    if (g.missing.some((s) => joins(s, p, q)) || g.closed.some((s) => joins(s, p, q))) continue;
    if (g.oneway.some((s) => same(s[0], q) && same(s[1], p))) continue;
    out.push(q);
  }
  return out;
}

/** Every walk from A to B that never comes to a crossing twice. */
function everyWalk(g: Grid): At[][] {
  const walks: At[][] = [];
  const go = (path: At[]) => {
    const here = path[path.length - 1]!;
    if (same(here, g.places[1]!.at)) {
      walks.push(path);
      return;
    }
    for (const q of stepsFrom(g, here)) if (!path.some((p) => same(p, q))) go([...path, q]);
  };
  go([g.places[0]!.at]);
  return walks;
}

function gatheredBy(g: Grid, walk: At[]): number {
  return g.things.filter((t) =>
    Array.isArray(t.at[0])
      ? walk.slice(1).some((q, k) => joins(t.at as [At, At], walk[k]!, q))
      : walk.some((p) => same(p, t.at as At)),
  ).length;
}

/** The fewest crossings that meet every piece of street, by trying every set of crossings. */
function fewestCover(g: Grid): number {
  const pieces = piecesOf(g.cols, g.rows).filter(
    ([a, b]) => !g.missing.some((s) => joins(s, a, b)),
  );
  const n = g.cols * g.rows;
  let best = n;
  for (let set = 0; set < 1 << n; set++) {
    const has = (p: At) => (set >> (p[1] * g.cols + p[0])) & 1;
    if (pieces.every(([a, b]) => has(a) || has(b))) {
      let size = 0;
      for (let k = set; k > 0; k >>= 1) size += k & 1;
      best = Math.min(best, size);
    }
  }
  return best;
}

test("the walks agree with a count of every walk on random grids", () => {
  const next = random(29);
  const solve = (g: Grid, question: StreetsQuestion) =>
    streetsSolver.solve(g as unknown as StreetsScene, question, {});
  const counted = { walks: 0, none: 0 };
  for (let round = 0; round < 300; round++) {
    const g = randomGrid(next);
    const walks = everyWalk(g);
    const lengths = walks.map((w) => w.length - 1);
    const shortest = Math.min(...lengths);
    const short = walks.filter((w) => w.length - 1 === shortest);
    const takes = short.map((w) => gatheredBy(g, w));
    const met = new Set(
      piecesOf(g.cols, g.rows)
        .filter(([a, b]) => !g.missing.some((s) => joins(s, a, b)))
        .flat()
        .map((at) => String(at)),
    );
    const goal = g.places[1]!.at;
    const gap = (p: At) => Math.abs(p[0] - goal[0]) + Math.abs(p[1] - goal[1]);
    const toward = walks.filter((w) => w.slice(1).every((q, k) => gap(q) < gap(w[k]!))).length;
    const about = JSON.stringify(g);
    const ab = { from: "A", to: "B" };
    const is = (question: StreetsQuestion, value: number | undefined) => {
      const proof = solve(g, question);
      if (value === undefined) assert.equal(proof.proved, false, about);
      else assert.deepEqual(proof.proved && proof.answer, { number: value }, about);
    };
    if (walks.length === 0) counted.none++;
    else counted.walks++;
    is({ ask: "count-shortest", ...ab }, short.length);
    is({ ask: "count-toward", ...ab }, toward);
    is({ ask: "shortest-length", ...ab }, walks.length ? shortest : undefined);
    is({ ask: "longest-route", ...ab }, walks.length ? Math.max(...lengths) : undefined);
    is({ ask: "count-visit-all", ...ab }, walks.filter((w) => w.length === met.size).length);
    is({ ask: "gathers-most", ...ab }, walks.length ? Math.max(...takes) : undefined);
    for (const count of [0, 1, 2])
      is({ ask: "count-gathering", ...ab, count }, takes.filter((t) => t === count).length);
    if (g.cols * g.rows <= 12) is({ ask: "fewest-watchers" }, fewestCover(g));
  }
  assert.ok(counted.walks > 150 && counted.none > 10, JSON.stringify(counted));
});

test("the places a walk meets, a well, and the watchers", () => {
  const open = grid(4, 3, {
    places: [
      { at: [0, 0], label: "A" },
      { at: [3, 0], label: "B" },
      { at: [0, 2], label: "C" },
      { at: [3, 2], label: "D" },
    ],
  });
  // Places an odd number of pieces apart have no crossing halfway.
  assert.deepEqual(answer(open, { ask: "count-equidistant", of: ["A", "B"] }), { number: 0 });
  assert.deepEqual(answer(open, { ask: "count-equidistant", of: ["A", "C"] }), { number: 4 });
  assert.deepEqual(answer(open, { ask: "least-total", of: ["A", "B"] }), { number: 3 });
  assert.deepEqual(answer(open, { ask: "least-total", of: ["A", "B", "C", "D"] }), {
    number: 10,
  });
  assert.deepEqual(answer(open, { ask: "shortest-length", from: "A", to: "D", via: "B" }), {
    number: 5,
  });
  // A place is named by its index among the places too, and the walk reads only those it names.
  const proof = prove("streets", open, { ask: "count-shortest", from: 0, to: 3 });
  assert.deepEqual(proof.proved && proof.answer, { number: 10 });
  assert.deepEqual(proof.reads, ["places[0]", "places[3]"]);
  const well = prove("streets", open, { ask: "least-total", of: [2, "A"] });
  assert.deepEqual(well.reads, ["places[0]", "places[2]"]);
  // A grid of 3 by 2 crossings: 7 pieces of street, and 3 watchers watch them all.
  assert.deepEqual(answer({ kind: "streets", cols: 3, rows: 2 }, { ask: "fewest-watchers" }), {
    number: 3,
  });
  const watched = {
    kind: "streets",
    cols: 4,
    rows: 3,
    closed: [
      [
        [0, 0],
        [1, 0],
      ],
    ],
  };
  assert.deepEqual(answer(watched, { ask: "fewest-watchers" }), { number: 6 });
  assert.deepEqual(prove("streets", watched, { ask: "fewest-watchers" }).reads, ["closed[0]"]);
});

test("a route gathers the things on its streets and at its crossings, each once", () => {
  const scene = {
    kind: "streets",
    cols: 3,
    rows: 3,
    route: [
      [0, 2],
      [0, 1],
      [1, 1],
      [1, 0],
      [0, 0],
      [0, 1],
    ],
    things: [
      {
        at: [
          [0, 1],
          [0, 2],
        ],
        thing: "fruit.apple",
      },
      { at: [0, 1], thing: "fruit.apple" },
      {
        at: [
          [1, 1],
          [1, 2],
        ],
        thing: "fruit.apple",
      },
      { at: [2, 2], thing: "fruit.apple" },
      {
        at: [
          [0, 0],
          [1, 0],
        ],
        thing: "fruit.apple",
      },
    ],
  };
  const bare = { kind: "streets", cols: 3, rows: 3, route: scene.route };
  assert.deepEqual(answer(bare, { ask: "route-length" }), { number: 5 });
  assert.deepEqual(answer(scene, { ask: "route-gathers" }), { number: 3 });
  assert.deepEqual(prove("streets", scene, { ask: "route-gathers" }).reads, [
    "route",
    "things[0]",
    "things[1]",
    "things[2]",
    "things[3]",
    "things[4]",
  ]);
});

test("the letters read a word, or any way down, one letter from each row", () => {
  const pyramid = { kind: "streets", style: "letters", letters: ["C", "AO", "TTT", "SSSS"] };
  assert.deepEqual(answer(pyramid, { ask: "count-readings", word: "CATS" }), { number: 4 });
  assert.deepEqual(answer(pyramid, { ask: "count-readings", word: "COTS" }), { number: 4 });
  assert.deepEqual(answer(pyramid, { ask: "count-readings", word: "CUTS" }), { number: 0 });
  assert.deepEqual(answer(pyramid, { ask: "count-readings" }), { number: 8 });
  assert.deepEqual(prove("streets", pyramid, { ask: "count-readings" }).reads, [
    "letters[0]",
    "letters[1]",
    "letters[2]",
    "letters[3]",
  ]);
});

test("a walk that cannot be made has no answer, and a search too long stops", () => {
  const cut = grid(3, 3, {
    closed: [
      [
        [1, 0],
        [2, 0],
      ],
      [
        [2, 0],
        [2, 1],
      ],
    ],
  });
  const why = (question: object) => {
    const proof = prove("streets", cut, question);
    assert.equal(proof.proved, false);
    return "why" in proof && proof.why;
  };
  for (const ask of ["shortest-length", "longest-route"])
    assert.equal(why({ ask, from: "A", to: "B" }), "no walk leads from A to B");
  assert.deepEqual(answer(cut, { ask: "count-shortest", from: "A", to: "B" }), { number: 0 });
  assert.deepEqual(answer(cut, { ask: "count-toward", from: "A", to: "B" }), { number: 0 });
  assert.deepEqual(answer(cut, { ask: "count-visit-all", from: "A", to: "B" }), { number: 0 });
  assert.deepEqual(answer(cut, { ask: "count-equidistant", of: ["A", "B"] }), { number: 0 });
  assert.equal(
    why({ ask: "least-total", of: ["A", "B"] }),
    "no crossing is reached from every place",
  );
  const coins = { ...cut, things: [{ at: [1, 1], thing: "thing.coin" }] };
  const most = prove("streets", coins, { ask: "gathers-most", from: "A", to: "B" });
  assert.equal("why" in most && most.why, "no walk leads from A to B");
  const third = {
    ...cut,
    places: [...cut.places, { at: [1, 1], label: "C" }],
  };
  const via = prove("streets", third, { ask: "shortest-length", from: "C", to: "A", via: "B" });
  assert.equal("why" in via && via.why, "no walk leads from C through B to A");
  // A grid of 6 by 6 crossings has more walks that never come back than the search tries.
  const big = prove("streets", grid(6, 6), { ask: "longest-route", from: "A", to: "B" });
  assert.equal("why" in big && big.why, "the search stops at 2000000 steps");
  const all = prove("streets", grid(6, 6), { ask: "count-visit-all", from: "A", to: "B" });
  assert.equal(all.proved, false);
});

test("a question that the scene does not fit is refused, saying why", () => {
  const letters = { kind: "streets", style: "letters", letters: ["C", "AA", "TTT", "SSSS"] };
  const route = {
    kind: "streets",
    cols: 3,
    rows: 2,
    route: [
      [0, 0],
      [1, 0],
    ],
  };
  const things = { things: [{ at: [1, 1], thing: "thing.coin" }] };
  const ab = { from: "A", to: "B" };
  const cases: [unknown, unknown, string[], unknown?][] = [
    [grid(3, 3), "walk", ['question: must be an object with ask, as {"ask": "count-shortest"}']],
    [
      grid(3, 3),
      { ask: "count-shortest", ...ab },
      ["givens.n: not a member of the givens of this solver, which takes none"],
      { n: 1 },
    ],
    [
      route,
      { ask: "route-length", from: "A" },
      ["question.from: not a member of a question route-length"],
    ],
    [
      grid(3, 3),
      { ask: "count-readings" },
      ['style: count-readings reads letters, in the style "letters"'],
    ],
    [letters, { ask: "count-readings", word: 4 }, ["question.word: must be a text"]],
    [
      letters,
      { ask: "count-readings", word: "cats" },
      ["question.word: capital letters or digits, as the letters are"],
    ],
    [
      letters,
      { ask: "count-readings", word: "CAT" },
      ['question.word: one letter from each of the 4 rows; "CAT" has 3'],
    ],
    [
      letters,
      { ask: "count-readings", word: "CATSCATSCA" },
      ["question.word: at most 9 characters"],
    ],
    [
      letters,
      { ask: "count-shortest", ...ab },
      ["style: count-shortest walks along streets, and the scene shows letters"],
    ],
    [
      grid(3, 3),
      { ask: "route-length" },
      [
        "route: route-length reads the route, and none is drawn",
        "places: route-length reads the route alone; leave them out",
      ],
    ],
    [
      { ...grid(3, 3), route: route.route },
      { ask: "count-shortest", ...ab },
      ["route: count-shortest reads no route; leave it out"],
    ],
    [
      grid(3, 3),
      { ask: "gathers-most", ...ab },
      ["things: gathers-most counts things, and none lie there"],
    ],
    [
      grid(3, 3, things),
      { ask: "count-shortest", ...ab },
      ["things: count-shortest reads no things; leave them out"],
    ],
    [
      {
        ...route,
        closed: [
          [
            [0, 0],
            [0, 1],
          ],
        ],
        oneway: [
          [
            [1, 0],
            [1, 1],
          ],
        ],
      },
      { ask: "route-length" },
      [
        "closed: route-length reads the route alone; leave them out",
        "oneway: route-length reads the route alone; leave them out",
      ],
    ],
    [
      {
        ...route,
        missing: [
          [
            [1, 0],
            [1, 1],
          ],
        ],
      },
      { ask: "route-length" },
      ["missing: route-length reads the route alone; leave them out"],
    ],
    [
      grid(3, 3),
      { ask: "count-shortest", from: "Z", to: "B" },
      ["question.from: none of places is labelled Z"],
    ],
    [
      grid(3, 3),
      { ask: "count-shortest", from: "A" },
      ["question.to: must be the index of one of places, or its label"],
    ],
    [
      grid(3, 3),
      { ask: "count-shortest", from: 5, to: "B" },
      ["question.from: there is no places[5]"],
    ],
    [
      grid(3, 3),
      { ask: "count-shortest", from: "A", to: 0 },
      ["question.to: a walk leads from one place to another"],
    ],
    [
      grid(3, 3),
      { ask: "shortest-length", ...ab, via: "B" },
      ["question.via: the walk passes a third place"],
    ],
    [
      grid(3, 3, things),
      { ask: "count-gathering", ...ab },
      ["question.count: must be a whole number"],
    ],
    [
      grid(3, 3, things),
      { ask: "count-gathering", ...ab, count: 17 },
      ["question.count: must be from 0 to 16"],
    ],
    [grid(3, 3), { ask: "count-equidistant", of: ["A"] }, ["question.of: must hold at least 2"]],
    [
      grid(3, 3),
      { ask: "count-equidistant", of: ["A", "B", 0] },
      ["question.of: must hold at most 2", "question.of[2]: names a place twice"],
    ],
    [grid(3, 3), { ask: "least-total", of: "AB" }, ["question.of: must be a list"]],
    [
      grid(3, 3),
      { ask: "least-total", of: ["A", "B", "A"] },
      ["question.of[2]: names a place twice"],
    ],
    [
      grid(3, 3),
      { ask: "count-shortest", from: "A", to: "B", count: 2 },
      ["question.count: not a member of a question count-shortest"],
    ],
  ];
  for (const [scene, question, problems, givens] of cases)
    assert.deepEqual(refused(scene, question, givens), problems, JSON.stringify(question));
});

test("a task with no scene is refused, and the facts are every street, place, thing and row", () => {
  assert.deepEqual(
    streetsSolver.check({ ask: "count-shortest", from: "A", to: "B" }, undefined, undefined),
    ["scene: count-shortest reads a scene of streets, and the task has none"],
  );
  assert.deepEqual(streetsSolver.check({ ask: "count-readings" }, undefined, undefined), [
    "scene: count-readings reads a scene of letters, and the task has none",
  ]);
  assert.equal(streetsSolver.check({ ask: "walk" }, undefined, undefined).length, 1);
  assert.equal(streetsSolver.solve(undefined, { ask: "route-length" }, {}).proved, false);
  const scene = {
    kind: "streets",
    cols: 4,
    rows: 3,
    missing: [
      [
        [0, 0],
        [1, 0],
      ],
    ],
    closed: [
      [
        [1, 1],
        [2, 1],
      ],
      [
        [2, 1],
        [3, 1],
      ],
    ],
    oneway: [
      [
        [0, 2],
        [1, 2],
      ],
    ],
    places: [{ at: [0, 1], label: "A" }],
    things: [{ at: [2, 2], thing: "thing.coin" }],
    route: [
      [0, 1],
      [0, 2],
    ],
  } as unknown as StreetsScene;
  assert.deepEqual(streetsSolver.facts(scene), [
    "missing[0]",
    "closed[0]",
    "closed[1]",
    "oneway[0]",
    "places[0]",
    "things[0]",
    "route",
  ]);
  assert.deepEqual(
    streetsSolver.facts(gallery[23]!),
    gallery[23]!.letters!.map((_, r) => `letters[${r}]`),
  );
  // A place the question does not name is a fact it does not read, and the gate refuses the task.
  const extra = {
    solver: "streets",
    scene: grid(3, 3),
    question: { ask: "fewest-watchers" },
    options: numbers(3, 4, 5, 6, 7),
    key: 1,
  };
  assert.deepEqual(checkTask(extra), [
    "scene: places[0] is a fact the solver did not read; the task does not need it",
    "scene: places[1] is a fact the solver did not read; the task does not need it",
  ]);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import type { GraphScene } from "../src/kinds/graph.ts";
import { SceneError } from "../src/render.ts";
import { graphSolver } from "../src/solve/graph.ts";
import { fewestCalls } from "../src/solve/graph-calls.ts";
import { joinedBy } from "../src/solve/graph-rule.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { fewestGroups, ones, placesIn } from "../src/solve/masks.ts";
import { type Proof, unread } from "../src/solve/proof.ts";
import { turns } from "./uses.ts";

const ask = (scene: unknown, question: unknown, givens?: unknown): Proof => {
  const proof = prove("graph", scene, question, givens);
  // What the picture shows is read by every question.
  if (scene !== undefined)
    assert.deepEqual(unread(graphSolver.facts(scene as never), proof.reads), []);
  return proof;
};
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = ask(scene, question, givens);
  assert.ok(proof.proved, JSON.stringify([question, givens, proof]));
  return proof.answer;
};
const open = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = ask(scene, question, givens);
  assert.ok(!proof.proved, JSON.stringify(proof));
  return [proof.why, proof.candidates];
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("graph", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};

/** net is a graph with its nodes round a circle, whose edges are "AB", or "A>B" with an arrow. */
function net(nodes: string, edges: string, more: object = {}): GraphScene {
  const turn = (i: number) => (2 * Math.PI * i) / nodes.length;
  const half = (v: number) => Math.round(2 * v) / 2;
  const at = [...nodes].map((_, i) => [
    half(10 + 10 * Math.cos(turn(i))),
    half(10 + 10 * Math.sin(turn(i))),
  ]);
  return {
    kind: "graph",
    nodes: [...nodes].map((id, i) => ({ id, at: at[i] as [number, number] })),
    ...(edges === ""
      ? {}
      : {
          edges: edges.split(" ").map((e) => ({
            from: e[0]!,
            to: e.at(-1)!,
            ...(e.includes(">") ? { arrow: true } : {}),
          })),
        }),
    ...more,
  };
}
/** squares is a net of rows and columns of circles two apart, each joined to the next in its row and column. */
function squares(
  rows: number,
  cols: number,
  extra: string[] = [],
  colours: Record<string, string> = {},
) {
  const id = (r: number, c: number) => "ABCDEFGHIJKLMNOP"[r * cols + c]!;
  const nodes = [];
  const edges = extra.map((e) => ({ from: e[0]!, to: e[1]! }));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      nodes.push({
        id: id(r, c),
        at: [2 * c, 2 * r],
        ...(colours[id(r, c)] ? { color: colours[id(r, c)] } : {}),
      });
      if (c + 1 < cols) edges.push({ from: id(r, c), to: id(r, c + 1) });
      if (r + 1 < rows) edges.push({ from: id(r, c), to: id(r + 1, c) });
    }
  return { kind: "graph", nodes, edges };
}
const cards = (...ns: (number | string)[]) => ({
  kind: "line",
  style: "row",
  things: ns.map((n) =>
    n === "?" ? { ask: true } : n === "" ? { empty: true } : { card: String(n) },
  ),
});
const round = (count: number, places: [number, unknown][], more: object = {}) => ({
  kind: "round",
  count,
  places: places.map(([at, n]) => ({
    at,
    thing: n === "?" ? { ask: true } : n === "" ? { empty: true } : { card: String(n) },
  })),
  ...more,
});
const visit = (want: string, more: object = {}) => ({ ask: "visit-all", want, ...more });
const number = (n: number) => ({ number: n });
const text = (t: string) => ({ text: t });

/** pathsOf lists by plain trial every walk that comes to no point twice, each as its points. */
function pathsOf(near: readonly number[]): number[][] {
  const out: number[][] = [];
  const go = (way: number[]) => {
    out.push(way);
    for (const j of placesIn(near[way.at(-1)!]!)) if (!way.includes(j)) go([...way, j]);
  };
  for (let i = 0; i < near.length; i++) go([i]);
  return out;
}
/** random gives numbers from 0 to 1 that are the same at every run. */
function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

test("visit-all finds the ends of a row of cards that a rule joins, as its topics ask", () => {
  const differ = { rule: { differ: [3, 5] } };
  const scene = cards(5, 3, 6, 2, 8, 4, 7);
  assert.deepEqual(answer(scene, visit("ends"), differ), text("4 and 6"));
  const task = {
    solver: "graph",
    scene,
    question: visit("ends"),
    givens: differ,
    options: ["2 and 8", "3 and 7", "4 and 5", "4 and 6", "5 and 6"].map(text),
    key: 3,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  assert.deepEqual(
    answer(undefined, visit("ends"), { from: 2, to: 8, ...differ }),
    text("4 and 6"),
  );
  assert.deepEqual(answer(scene, visit("ends", { from: 4 }), differ), text("6"));
  const squared = { from: 1, to: 15, rule: { sum: "square" } };
  assert.deepEqual(answer(undefined, visit("ends"), squared), text("8 and 9"));
  const into = { numbers: [3, 4, 8, 12, 16, 24, 27, 28], rule: { divides: true } };
  assert.deepEqual(answer(undefined, visit("ends"), into), text("27 and 28"));
  // Eighteen numbers, the most there can be: 16 and 18 stand alone at the ends of no row.
  assert.deepEqual(answer(undefined, visit("can"), { from: 1, to: 18, rule: { sum: "square" } }), {
    truth: false,
  });
  assert.deepEqual(answer(undefined, visit("can"), { from: 1, to: 17, rule: { sum: "square" } }), {
    truth: true,
  });
  assert.deepEqual(open(undefined, visit("ends"), { from: 1, to: 18, rule: { sum: "square" } }), [
    "no walk comes to every point",
    [],
  ]);
  const wide = open(undefined, visit("ends"), { from: 1, to: 18, rule: { sum: "prime" } });
  assert.equal(wide[0], "the walks over every point have different ends");
  assert.ok((wide[1] as unknown[]).length >= 2);
});

test("visit-all finds the number at the question mark of a ring and of a row", () => {
  const ring = { from: 1, to: 8, rule: { differ: [3, 5] } };
  assert.deepEqual(
    answer(
      round(8, [
        [1, 1],
        [5, "?"],
      ]),
      visit("at"),
      ring,
    ),
    number(5),
  );
  assert.deepEqual(
    answer(
      round(
        8,
        [
          [3, 1],
          [7, "?"],
          [4, ""],
        ],
        { numbers: true, look: "table" },
      ),
      visit("at"),
      ring,
    ),
    number(5),
  );
  const row = { numbers: [7, 2, 3, 4, 5, 6, 8], rule: { differ: [3, 5] } };
  assert.deepEqual(answer(cards(4, "", "?", "", "", "", ""), visit("at"), row), number(2));
  assert.deepEqual(answer(cards("", "", 2, "", "", "", "?"), visit("at"), row), number(6));
  // The neighbour of 1 in the ring is 4 on one side and 6 on the other.
  assert.deepEqual(
    open(
      round(8, [
        [1, 1],
        [2, "?"],
      ]),
      visit("at"),
      ring,
    ),
    ['more than one number fits the "?"', [number(4), number(6)]],
  );
  assert.deepEqual(open(cards(2, "", "?", "", "", "", ""), visit("at"), row), [
    "the numbers cannot be laid so",
    [],
  ]);
});

test("visit-all reads a graph: whether a walk comes to all, how many it can, and its ends", () => {
  const faces = { U: "ABCD", V: "EFGH", W: "ABEF", X: "CDGH", Y: "ACEG", Z: "BDFH" };
  const cube = net(
    "ABCDEFGHUVWXYZ",
    Object.entries(faces)
      .flatMap(([f, corners]) => [...corners].map((c) => c + f))
      .join(" "),
  );
  // Solved straight, for the lines of a cube laid round a circle pass too close to other nodes.
  const inCube = (question: unknown) => graphSolver.solve(cube, question as never, {});
  const reads = graphSolver.facts(cube);
  assert.deepEqual(graphSolver.check(visit("most"), undefined, cube), []);
  assert.deepEqual(inCube(visit("most")), { proved: true, answer: number(13), reads });
  assert.deepEqual(inCube(visit("can")), { proved: true, answer: { truth: false }, reads });
  assert.deepEqual(inCube(visit("most", { closed: true })), {
    proved: true,
    answer: number(12),
    reads,
  });
  const nine = squares(3, 3);
  assert.deepEqual(answer(nine, visit("can")), { truth: true });
  assert.deepEqual(answer(nine, visit("can", { closed: true })), { truth: false });
  assert.deepEqual(answer(nine, visit("most", { closed: true })), number(8));
  assert.deepEqual(answer(nine, visit("can", { from: "B" })), { truth: false });
  assert.deepEqual(answer(nine, visit("most", { from: "B" })), number(8));
  assert.deepEqual(answer(nine, visit("most", { to: "B" })), number(8));
  assert.deepEqual(answer(nine, visit("can", { from: "A", to: "E" })), { truth: true });
  const tail = net("ABCDE", "AB BC CA CD DE");
  assert.deepEqual(open(tail, visit("ends")), [
    "the walks over every point have different ends",
    [text("A and E"), text("B and E")],
  ]);
  assert.deepEqual(answer(net("ABCD", "AB BC CD"), visit("ends")), text("A and D"));
  assert.deepEqual(answer(net("ABCD", "AB BC CD"), visit("ends", { from: "D" })), text("A"));
  assert.deepEqual(open(tail, visit("ends", { from: "C" })), [
    "no walk from C comes to every point",
    [],
  ]);
  assert.deepEqual(open(tail, visit("ends", { from: "E" })), [
    "the walks from E over every point end at different points",
    [text("A"), text("B")],
  ]);
  const two = net("ABCDE", "AB BC DE");
  assert.deepEqual(open(two, visit("most", { from: "A", to: "D" })), ["no walk leads there", []]);
  assert.deepEqual(open(two, visit("most", { closed: true })), ["no walk closes", []]);
});

test("visit-all, trips and the fewest groups agree with plain trial on random nets", () => {
  const next = random(7);
  for (let k = 0; k < 60; k++) {
    const size = 4 + (k % 4);
    const pairs: [number, number][] = [];
    for (let i = 0; i < size; i++)
      for (let j = i + 1; j < size; j++) if (next() < 0.45) pairs.push([i, j]);
    if (pairs.length === 0) continue;
    const names = "ABCDEFG".slice(0, size);
    const scene = net(names, pairs.map(([i, j]) => `${names[i]}${names[j]}`).join(" "));
    // Solved straight, for the picture of a random net may run an edge through a node.
    const solve = (q: object, g: object = {}) => {
      const proof = graphSolver.solve(scene, q as never, g);
      return proof.proved ? proof.answer : proof.candidates;
    };
    const near = Array.from({ length: size }, (_, i) =>
      pairs.reduce((set, [a, b]) => set | (a === i ? 1 << b : b === i ? 1 << a : 0), 0),
    );
    const paths = pathsOf(near);
    const full = paths.filter((p) => p.length === size);
    assert.deepEqual(solve(visit("can")), { truth: full.length > 0 });
    assert.deepEqual(solve(visit("most")), number(Math.max(...paths.map((p) => p.length))));
    const between = paths.filter((p) => p[0] === 0 && p.at(-1) === 1).map((p) => p.length);
    assert.deepEqual(
      solve(visit("most", { from: 0, to: 1 })),
      between.length ? number(Math.max(...between)) : [],
    );
    const rings = paths
      .filter((p) => p.length > 2 && (near[p[0]!]! >> p.at(-1)!) & 1)
      .map((p) => p.length);
    assert.deepEqual(
      solve(visit("most", { closed: true })),
      rings.length ? number(Math.max(...rings)) : [],
    );
    assert.deepEqual(solve(visit("can", { closed: true })), { truth: rings.includes(size) });
    const ends = [
      ...new Set(
        full.filter((p) => p[0]! < p.at(-1)!).map((p) => `${names[p[0]!]} and ${names[p.at(-1)!]}`),
      ),
    ].sort();
    const told = solve(visit("ends"));
    if (ends.length === 1) assert.deepEqual(told, text(ends[0]!));
    else {
      assert.ok(Array.isArray(told) && told.length >= Math.min(10, ends.length));
      assert.deepEqual(told, ends.slice(0, told.length).map(text));
    }
    for (const roads of [2, 3])
      assert.deepEqual(
        solve({ ask: "trips", roads }),
        number(paths.filter((p) => p.length === roads + 1).length / 2),
      );
    const fits = (n: number, at = 0, groups: number[] = []): boolean =>
      at === size ||
      Array.from({ length: n }, (_, g) => g).some(
        (g) =>
          groups.every((h, i) => h !== g || !((near[at]! >> i) & 1)) &&
          fits(n, at + 1, [...groups, g]),
      );
    const least = [1, 2, 3, 4, 5, 6, 7].find((n) => fits(n))!;
    assert.equal(fewestGroups(near, 1_000_000), least);
  }
  assert.equal(fewestGroups(joinedBy([2, 3, 4, 5], { sum: "prime" }), 1), undefined);
  assert.equal(ones(0b1011), 3);
});

test("fewest-colours sorts numbers that a rule joins into groups, with no scene", () => {
  const colours = { ask: "fewest-colours" };
  const cases: [object, number][] = [
    [{ from: 2, to: 12, rule: { divides: true } }, 3],
    [{ from: 1, to: 20, rule: { differ: [1, 2, 5] } }, 3],
    [{ from: 1, to: 16, rule: { differ: [2, 3, 5, 7, 11, 13] } }, 4],
    [{ from: 1, to: 30, rule: { divides: true } }, 5],
    [{ numbers: [1, 9], rule: { sum: [10, 30] } }, 2],
    [{ from: 1, to: 30, rule: { differ: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] } }, 13],
  ];
  for (const [givens, groups] of cases)
    assert.deepEqual(answer(undefined, colours, givens), number(groups), JSON.stringify(givens));
  assert.deepEqual(refused(undefined, colours), [
    'givens: fewest-colours with no scene needs numbers and the rule that joins them, as {"from": 2, "to": 12, "rule": {"divides": true}}',
  ]);
  assert.deepEqual(refused(undefined, colours, { from: 1, to: 31, rule: { divides: true } }), [
    "givens.to: must leave 2 to 30 numbers from 1 on, and this leaves 31",
  ]);
  assert.deepEqual(refused(undefined, colours, { from: 1, to: 31.5, rule: { divides: true } }), [
    "givens.to: must be a whole number",
  ]);
});

test("a rule and its numbers are refused with their paths", () => {
  const can = visit("can");
  const range = { from: 1, to: 6 };
  const cases: [unknown, unknown, string[]][] = [
    [
      undefined,
      { ...range },
      [
        'givens.rule: must say which two numbers are joined, as {"sum": "square"}, {"differ": [3, 5]} or {"divides": true}',
      ],
    ],
    [undefined, { ...range, rule: { divides: false } }, ["givens.rule.divides: must be true"]],
    [
      undefined,
      { ...range, rule: { differ: [3, 3, 0] } },
      [
        "givens.rule.differ[1]: 3 is there already",
        "givens.rule.differ[2]: must be from 1 to 9999",
      ],
    ],
    [
      undefined,
      { ...range, rule: { sum: "cube" } },
      ["givens.rule.sum: must be one of square, prime"],
    ],
    [undefined, { ...range, rule: { sum: [1] } }, ["givens.rule.sum[0]: must be from 2 to 20000"]],
    [undefined, { ...range, rule: { differ: [9] } }, ["givens.rule: joins no two of the numbers"]],
    [
      undefined,
      { ...range, numbers: [1, 2, 3, 4], rule: { divides: true } },
      ["givens: tell the numbers by from and to, or one by one by numbers"],
    ],
    [
      undefined,
      { numbers: [1, 2, 2], rule: { divides: true } },
      ["givens.numbers: must hold at least 4", "givens.numbers[2]: 2 is there already"],
    ],
    [
      undefined,
      undefined,
      [
        'givens: must be an object with the rule that joins the numbers, as {"rule": {"differ": [3, 5]}}',
      ],
    ],
    [
      cards(1, 2, 3, 4),
      { ...range, rule: { divides: true } },
      [
        "givens.from: not a member of the givens of visit-all with the numbers on cards",
        "givens.to: not a member of the givens of visit-all with the numbers on cards",
      ],
    ],
    [
      cards(1, 2, 3, "?"),
      { rule: { divides: true } },
      ['things[3]: must be a card with a whole number from 1 to 10000, as {"card": "7"}'],
    ],
    [
      cards(1, 2, 2, "0"),
      { rule: { divides: true } },
      [
        "things[2]: the number 2 is on another card too",
        'things[3]: must be a card with a whole number from 1 to 10000, as {"card": "7"}',
      ],
    ],
    [cards(1, 2, 3), { rule: { divides: true } }, ["things: visit-all reads 4 cards or more"]],
    [
      { ...cards(1, 2, 3, 4), labels: ["a", "b", "c", "d"] },
      { rule: { divides: true } },
      ["labels: visit-all reads the cards alone; leave labels out"],
    ],
    [
      { kind: "line", style: "fence", count: 4 },
      { rule: { divides: true } },
      ["style: visit-all reads the cards of a row, style row, not fence"],
    ],
    [
      round(4, [[1, 1]]),
      { rule: { divides: true } },
      ["scene.kind: a ring of cards is read by visit-all with want at alone"],
    ],
  ];
  for (const [scene, givens, problems] of cases)
    assert.deepEqual(refused(scene, can, givens), problems, JSON.stringify([scene, givens]));
});

test("visit-all refuses what it does not read", () => {
  const rule = { divides: true };
  const all = { from: 1, to: 4, rule };
  const square = net("ABCD", "AB BC CD DA");
  const cases: [unknown, unknown, unknown, string[]][] = [
    [square, visit("all"), undefined, ["question.want: must be one of can, most, ends, at"]],
    [
      square,
      visit("ends", { to: "A" }),
      undefined,
      ["question.to: not a member of visit-all with want ends"],
    ],
    [
      square,
      visit("can", { from: "A", closed: true }),
      undefined,
      [
        "question.closed: a walk that closes starts and ends at no one point; leave from and to out",
      ],
    ],
    [
      square,
      visit("can", { from: "A", to: "A" }),
      undefined,
      ["question.to: a walk leads from one point to another"],
    ],
    [
      square,
      visit("can", { from: "Q" }),
      undefined,
      ["question.from: no node has the id or the name Q"],
    ],
    [
      square,
      visit("can"),
      { rule },
      [
        "givens.rule: not a member of the givens of visit-all with a scene of a graph, which takes none",
      ],
    ],
    [
      square,
      visit("at"),
      all,
      [
        'scene: visit-all with want at reads the places of a row of cards, a line of style row, or of a ring, a scene of round, one of them "?"',
      ],
    ],
    [
      undefined,
      visit("at"),
      all,
      [
        'scene: visit-all with want at reads the places of a row of cards, a line of style row, or of a ring, a scene of round, one of them "?"',
      ],
    ],
    [net("ABC", "AB BC"), visit("can"), undefined, ["nodes: visit-all reads 4 points or more"]],
    [
      net("ABCD", "AB B>C CD"),
      visit("can"),
      undefined,
      ["edges[1].arrow: visit-all reads edges both ways; leave it out"],
    ],
    [undefined, visit("can", { from: 9 }), all, ["question.from: must be one of the numbers"]],
    [
      cards(1, "?", ""),
      visit("at"),
      all,
      ["things: 3 places for 4 numbers; each stands at a place of its own"],
    ],
    [
      cards("", "?", "", "?"),
      visit("at"),
      all,
      [
        'things: one place shows "?", and here 2 do',
        "things: some places hold their number card, and none does",
      ],
    ],
    [
      round(4, [
        [1, 7],
        [2, "?"],
      ]),
      visit("at"),
      all,
      ["places: the card 7 is none of the numbers"],
    ],
    [
      {
        ...round(4, [
          [1, 1],
          [2, "?"],
        ]),
        start: 1,
      },
      visit("at"),
      all,
      ["start: visit-all reads the places of a ring alone; leave start out"],
    ],
    [
      {
        kind: "round",
        count: 4,
        places: [
          { at: 1, thing: { card: "1" }, label: "Ann" },
          { at: 2, thing: "fruit.pear" },
        ],
      },
      visit("at"),
      all,
      ["places[0].label: visit-all reads what stands at a place; leave it out"],
    ],
    [
      round(4, [
        [1, 1],
        [2, "?"],
        [3, "x"],
      ]),
      visit("at"),
      all,
      [
        'places[2].thing: must be a card with a whole number from 1 to 10000, as {"card": "7"}, "?" or an empty place',
      ],
    ],
    [
      cards(1, 2, 3, 4),
      { ask: "degree", of: "A" },
      undefined,
      ["scene.kind: degree reads a scene of a graph, not of line"],
    ],
  ];
  for (const [scene, question, givens, problems] of cases)
    assert.deepEqual(
      refused(scene, question, givens),
      problems,
      JSON.stringify([question, givens]),
    );
  const dots = net("ABCD", "AB BC CD", { labels: false });
  dots.nodes.forEach((nd) => {
    nd.look = "dot";
  });
  assert.deepEqual(refused(dots, visit("ends")), [
    "labels: visit-all answers with the names of nodes; draw them",
  ]);
  const fruit = {
    ...cards(1, 2, 3, 4),
    things: ["fruit.pear", { card: "2" }, { card: "3" }, { card: "4" }],
  };
  assert.deepEqual(refused(fruit, visit("can"), { rule }), [
    'things[0]: must be a card with a whole number from 1 to 10000, as {"card": "7"}',
  ]);
});

test("trips of two and of three roads are counted once for both ways", () => {
  const nine = squares(3, 3);
  assert.deepEqual(answer(nine, { ask: "trips", roads: 2 }), number(22));
  assert.deepEqual(answer(nine, { ask: "trips", roads: 3 }), number(40));
  const two = {
    kind: "graph",
    nodes: [
      [0, 0],
      [9, 0],
      [9, 9],
      [0, 9],
      [3, 3],
      [6, 3],
      [6, 6],
      [3, 6],
    ].map((at, i) => ({ id: "ABCDEFGH"[i], at })),
    edges: ["AB", "BC", "CD", "DA", "EF", "FG", "GH", "HE", "AE", "BF", "CG", "DH"].map((e) => ({
      from: e[0],
      to: e[1],
    })),
  };
  assert.deepEqual(answer(two, { ask: "trips", roads: 2 }), number(24));
  assert.deepEqual(answer(two, { ask: "trips", roads: 3 }), number(48));
  const twice = net("ABC", "AB BC");
  twice.edges!.push({ from: "B", to: "A", bend: 1 });
  assert.deepEqual(refused(twice, { ask: "trips", roads: 4 }), [
    "question.roads: must be from 2 to 3",
    "edges[2]: joins the nodes of edges[0]; trips reads one edge a pair",
  ]);
  assert.deepEqual(refused(undefined, { ask: "trips", roads: 2 }), [
    "scene: trips reads a scene of a graph, and the task has none",
  ]);
});

const again = (want: string, more: object = {}) => ({ ask: "home-again", want, ...more });

test("home-again follows a move till all are home", () => {
  const rings = net("ABCDEFGH", "A>B B>C C>A D>E E>F F>G G>H H>D");
  assert.deepEqual(answer(rings, again("all")), number(15));
  assert.deepEqual(answer(rings, again("home", { steps: 100 })), number(5));
  assert.deepEqual(answer(rings, again("home", { steps: 7 })), number(0));
  assert.deepEqual(answer(rings, again("after", { steps: 50, of: "A" })), text("C"));
  assert.deepEqual(answer(rings, again("after", { steps: 50, of: "D" })), text("D"));
  const goes = { goes: [2, 3, 1, 4, 6, 5] };
  assert.deepEqual(answer(undefined, again("all"), goes), number(6));
  assert.deepEqual(answer(undefined, again("home", { steps: 3 }), goes), number(4));
  assert.deepEqual(answer(undefined, again("after", { steps: 10000, of: 1 }), goes), number(2));
  // A point with no arrow stays where it is, home after every move.
  const swap = net("ABC", "A>B B>A");
  swap.edges![0]!.bend = 1;
  swap.edges![1]!.bend = 1;
  assert.deepEqual(answer(swap, again("home", { steps: 1 })), number(1));
  const missing = net("ABCDEFGHI", "A>E E>C C>B D>H H>G F>I");
  assert.deepEqual(answer(missing, again("longest")), number(20));
  assert.deepEqual(answer(net("ABCDEFG", ""), again("longest")), number(12));
  assert.deepEqual(answer(net("ABC", "A>B B>C"), again("longest")), number(3));
});

test("home-again refuses a move that is none, and givens it does not read", () => {
  const all = again("all");
  const cases: [unknown, unknown, unknown, string[]][] = [
    [
      net("ABC", "A>B B>C"),
      all,
      undefined,
      [
        "nodes[0]: an arrow leaves A and none leads to it; only want longest reads missing arrows",
        "nodes[2]: an arrow leads to C and none leaves it; only want longest reads missing arrows",
      ],
    ],
    [
      net("ABC", "A>B A>C"),
      again("longest"),
      undefined,
      ["nodes[0]: 2 arrows leave A; one goes one way"],
    ],
    [
      net("ABC", "A>C B>C"),
      again("longest"),
      undefined,
      ["nodes[2]: 2 arrows lead to C, one at the most"],
    ],
    [
      net("ABC", "AB B>C"),
      all,
      undefined,
      ["edges[0].arrow: home-again reads the way each edge goes; give it an arrow"],
    ],
    [net("AB", "A>B"), all, undefined, ["nodes: home-again reads 3 points or more"]],
    [net("ABC", ""), all, undefined, ["edges: home-again reads arrows, and the scene has none"]],
    [
      net("ABC", "A>B B>C C>A"),
      again("longest"),
      undefined,
      ["edges: want longest reads 1 to 7 missing arrows, and 0 are"],
    ],
    [
      net("ABC", "A>B B>C C>A"),
      again("all", { steps: 3 }),
      undefined,
      ["question.steps: not a member of home-again with want all"],
    ],
    [
      net("ABC", "A>B B>C C>A", { labels: false }),
      again("after", { steps: 0, of: "Z" }),
      undefined,
      [
        "question.steps: must be from 1 to 10000",
        "question.of: no node has the id or the name Z",
        "labels: home-again answers with the name of a node; draw them",
      ],
    ],
    [
      undefined,
      all,
      undefined,
      [
        'givens: home-again with no scene needs the place each place goes to, as {"goes": [2, 3, 1]}',
      ],
    ],
    [
      undefined,
      all,
      { goes: [2, 2, 4] },
      [
        "givens.goes[1]: two places go to 2; each goes to its own",
        "givens.goes[2]: must be from 1 to 3",
      ],
    ],
    [undefined, all, { goes: [1, 2, 3] }, ["givens.goes: every place stays, so nobody moves"]],
    [
      undefined,
      again("longest"),
      { goes: [2, 3, 1] },
      ["scene: want longest reads a graph with arrows missing, and the task has none"],
    ],
    [
      undefined,
      again("after", { steps: 2, of: 4 }),
      { goes: [2, 3, 1] },
      ["question.of: must be from 1 to 3"],
    ],
    [
      undefined,
      again("some"),
      { goes: [2, 3, 1] },
      ["question.want: must be one of all, home, after, longest"],
    ],
  ];
  for (const [scene, question, givens, problems] of cases)
    assert.deepEqual(
      refused(scene, question, givens),
      problems,
      JSON.stringify([question, givens]),
    );
});

test("home-again agrees with moving everybody one move at a time", () => {
  const next = random(3);
  for (let k = 0; k < 40; k++) {
    const size = 3 + (k % 8);
    const left = Array.from({ length: size }, (_, i) => i + 1);
    const goes = left.map(() => 0).map(() => left.splice(Math.floor(next() * left.length), 1)[0]!);
    if (goes.every((v, i) => v === i + 1)) continue;
    let at = goes.map((_, i) => i + 1);
    const home = () => at.filter((v, i) => v === i + 1).length;
    for (let steps = 1; ; steps++) {
      at = at.map((v) => goes[v - 1]!);
      assert.deepEqual(answer(undefined, again("home", { steps }), { goes }), number(home()));
      assert.deepEqual(
        answer(undefined, again("after", { steps, of: 1 }), { goes }),
        number(at[0]!),
      );
      if (home() === size) {
        assert.deepEqual(answer(undefined, again("all"), { goes }), number(steps));
        break;
      }
    }
  }
});

const sides = (want: string) => ({ ask: "two-sides", want });

test("two-sides counts the same lines from both sides", () => {
  const club = { each: [5, 3], all: [21, 29] };
  assert.deepEqual(answer(undefined, sides("second"), club), number(15));
  assert.deepEqual(answer(undefined, sides("first"), club), number(9));
  assert.deepEqual(answer(undefined, sides("all"), club), number(24));
  assert.deepEqual(answer(undefined, sides("lines"), club), number(45));
  assert.deepEqual(answer(undefined, sides("first"), { each: [7, 4], more: 6 }), number(8));
  assert.deepEqual(answer(undefined, sides("second"), { each: [1, 3], first: 21 }), number(7));
  assert.deepEqual(
    answer(undefined, sides("first"), { each: [1, 3], second: 7, all: [20, 30] }),
    number(21),
  );
  // 3 and 5 would be 8 together, but one of the 3 would have 5 books of 5, and one of the 5 3 of 3.
  assert.deepEqual(answer(undefined, sides("second"), { each: [5, 3], all: [2, 9] }), number(5));
  assert.deepEqual(open(undefined, sides("second"), { each: [10, 6], all: [2, 9] }), [
    "no numbers of the two kinds fit",
    [],
  ]);
  assert.deepEqual(open(undefined, sides("second"), { each: [5, 3], all: [20, 41] }), [
    "more than one number fits: 15, 20, 25",
    [15, 20, 25].map(number),
  ]);
  const cases: [unknown, unknown, unknown, string[]][] = [
    [
      undefined,
      sides("first"),
      undefined,
      [
        'givens: must be an object with each and one or two of first, second, all and more, as {"each": [5, 3], "all": [21, 29]}',
      ],
    ],
    [
      undefined,
      sides("first"),
      { each: [5, 3] },
      ["givens: two-sides takes one or two of first, second, all and more, and this tells 0"],
    ],
    [
      undefined,
      sides("first"),
      { each: [5, 0], first: 4 },
      ["givens.each[1]: must be from 1 to 100", "question.want: givens.first tells it already"],
    ],
    [
      undefined,
      sides("first"),
      { each: [5, 3], all: [30, 20] },
      ["givens.all: must be the least and then the most of both together"],
    ],
    [
      net("AB", "AB"),
      sides("lines"),
      { each: [5, 3], first: 3 },
      ["scene: two-sides reads no scene; the statement tells it all"],
    ],
  ];
  for (const [scene, question, givens, problems] of cases)
    assert.deepEqual(refused(scene, question, givens), problems, JSON.stringify(givens));
});

const calls = { ask: "fewest-calls" };

test("fewest-calls brings all the news to everybody, by calls, letters and rounds", () => {
  const huts = net("ABCDEFG", "AB BC CD DA EA FC GF GC");
  assert.deepEqual(answer(huts, calls), number(10));
  const people = (n: number, more: object = {}) => ({ people: n, ...more });
  assert.deepEqual(answer(undefined, calls, people(4)), number(4));
  assert.deepEqual(answer(undefined, calls, people(5)), number(6));
  assert.deepEqual(answer(undefined, calls, people(6)), number(8));
  assert.deepEqual(answer(undefined, calls, people(4, { letters: true })), number(6));
  assert.deepEqual(answer(undefined, { ...calls, "at-once": true }, people(6)), number(3));
  assert.deepEqual(answer(net("ABCDE", "AB BC CD DE EA"), calls), number(7));
  assert.deepEqual(answer(net("ABCDEF", "AB BC CD DE EF FA"), calls), number(9));
  const known = { ...calls, know: true };
  assert.deepEqual(
    answer(
      undefined,
      known,
      people(4, {
        calls: [
          [1, 2],
          [3, 4],
          [1, 3],
          [2, 4],
        ],
      }),
    ),
    number(4),
  );
  assert.deepEqual(
    answer(
      undefined,
      known,
      people(4, {
        calls: [
          [1, 2],
          [3, 4],
          [1, 3],
        ],
      }),
    ),
    number(2),
  );
  assert.deepEqual(
    answer(
      undefined,
      known,
      people(3, {
        letters: true,
        calls: [
          [1, 2],
          [2, 3],
          [3, 1],
        ],
      }),
    ),
    number(2),
  );
  assert.deepEqual(
    answer(net("ABC", "A>B BC"), known, {
      calls: [
        ["A", "B"],
        ["C", "B"],
      ],
    }),
    number(2),
  );
});

test("the fewest calls and rounds agree with trying every state in order", () => {
  /** plain tries every call, or every set of calls of different people, from every state, layer by layer. */
  const plain = (
    size: number,
    lines: { a: number; b: number; both: boolean }[],
    atOnce: boolean,
  ) => {
    const moves: (typeof lines)[] = [];
    const go = (from: number, now: typeof lines) => {
      if (now.length > 0) moves.push(now);
      if (now.length > 0 && !atOnce) return;
      for (let i = from; i < lines.length; i++)
        if (!now.some((l) => [l.a, l.b].some((p) => p === lines[i]!.a || p === lines[i]!.b)))
          go(i + 1, [...now, lines[i]!]);
    };
    go(0, []);
    const full = 2 ** size - 1;
    let layer = new Map([
      [lines.length ? "start" : "", Array.from({ length: size }, (_, i) => 1 << i)],
    ]);
    const seen = new Set<string>();
    for (let count = 0; ; count++) {
      const next: typeof layer = new Map();
      for (const known of layer.values()) {
        if (known.every((own) => own === full)) return count;
        for (const move of moves) {
          const now = [...known];
          for (const { a, b, both } of move) {
            now[b] = known[a]! | known[b]!;
            if (both) now[a] = now[b]!;
          }
          const key = now.join();
          if (!seen.has(key)) {
            seen.add(key);
            next.set(key, now);
          }
        }
      }
      layer = next;
    }
  };
  for (const size of [3, 4])
    for (const both of [true, false])
      for (const atOnce of [true, false]) {
        const all = Array.from({ length: size }, (_, i) => i);
        const lines = all.flatMap((a) =>
          all.flatMap((b) => (a < b || (!both && a !== b) ? [{ a, b, both }] : [])),
        );
        assert.equal(
          fewestCalls(size, lines, atOnce, true),
          plain(size, lines, atOnce),
          `${size} ${both} ${atOnce}`,
        );
      }
  const next = random(11);
  for (let k = 0; k < 40; k++) {
    const size = 3 + (k % 3);
    // A ring of lines, or of arrows one way, and a few more of either sort: the news can come to all.
    const arrows = k % 2 === 0;
    const lines = Array.from({ length: size }, (_, i) => ({
      a: i,
      b: (i + 1) % size,
      both: !arrows || next() < 0.3,
    }));
    for (let extra = 0; extra < k % 4; extra++) {
      const [a, b] = [Math.floor(next() * size), Math.floor(next() * size)];
      if (a !== b) lines.push({ a, b, both: next() < 0.5 });
    }
    for (const atOnce of [false, true])
      assert.equal(
        fewestCalls(size, lines, atOnce, false),
        plain(size, lines, atOnce),
        JSON.stringify([lines, atOnce]),
      );
  }
});

test("fewest-calls refuses news that cannot come to all, and calls along no line", () => {
  const known = { ...calls, know: true };
  const cases: [unknown, unknown, unknown, string[]][] = [
    [
      net("ABC", "AB"),
      calls,
      undefined,
      ["edges: no calls along them bring all the news to everybody"],
    ],
    [
      net("ABC", "A>B BC"),
      calls,
      undefined,
      ["edges: no calls along them bring all the news to everybody"],
    ],
    [
      net("ABCDEFGH", "AB BC CD DE EF FG GH"),
      calls,
      undefined,
      ["nodes: fewest-calls reads 3 to 7 points, not 8"],
    ],
    [
      net("ABCDEF", "AB AC AD AE AF BC BD BE BF CD CE"),
      calls,
      undefined,
      ["edges: fewest-calls reads at most 10 lines, and there are 11"],
    ],
    [
      net("ABC", "AB BC"),
      calls,
      { people: 3 },
      [
        "givens.people: not a member of the givens of fewest-calls with a scene; only know true takes calls",
      ],
    ],
    [undefined, calls, undefined, ["givens.people: must be a whole number"]],
    [undefined, calls, 3, ['givens: must be an object, as {"people": 5}']],
    [
      undefined,
      { ...known, "at-once": true },
      { people: 3, calls: [[1, 2]] },
      ["question.at-once: with know the calls are made one after another, in order"],
    ],
    [
      undefined,
      known,
      { people: 3, calls: [[1, 1], [1, 4], [1], [1, 2]] },
      [
        "givens.calls[0]: nobody calls themselves",
        "givens.calls[1][1]: must be from 1 to 3",
        "givens.calls[2]: must hold at least 2",
      ],
    ],
    [
      net("ABC", "A>B BC"),
      known,
      {
        calls: [
          ["B", "A"],
          ["A", "Z"],
        ],
      },
      [
        "givens.calls[0]: no line leads from the one to the other",
        "givens.calls[1][1]: no node has the id or the name Z",
      ],
    ],
  ];
  for (const [scene, question, givens, problems] of cases)
    assert.deepEqual(
      refused(scene, question, givens),
      problems,
      JSON.stringify([question, givens]),
    );
});

const repaint = (want: string, more: object = {}) => ({ ask: "repaint", want, ...more });

test("repaint follows every painting, and no colours come back", () => {
  const red = { A: "red", E: "red", F: "red", G: "red" };
  const blue = Object.fromEntries([..."BCDHI"].map((id) => [id, "blue"]));
  const houses = squares(3, 3, ["AE", "EI"], { ...red, ...blue });
  assert.deepEqual(answer(houses, repaint("returns")), { truth: false });
  assert.deepEqual(answer(houses, repaint("most")), number(9));
  const fewer = repaint("most", { to: "fewer" });
  // Of three in a row, red, red and blue, only the first has all its neighbours of its own colour.
  const three = net("ABC", "AB BC");
  three.nodes[0]!.color = "red";
  three.nodes[1]!.color = "red";
  assert.deepEqual(answer(three, fewer), number(1));
  assert.deepEqual(answer(three, repaint("returns", { to: "fewer" })), { truth: false });
  assert.deepEqual(answer(three, repaint("most")), number(1));
  const pair = net("ABC", "AB BC");
  pair.nodes[0]!.color = "red";
  pair.nodes[2]!.color = "red";
  assert.deepEqual(refused(pair, fewer), [
    "nodes: no circle can be painted at the start, so nothing moves",
  ]);
  const cases: [unknown, unknown, string[]][] = [
    [
      net("ABC", "AB BC"),
      repaint("most"),
      ["nodes: repaint reads circles of two colours, and 1 are shown"],
    ],
    [
      net("AB", "AB"),
      repaint("least", { to: "all" }),
      [
        "question.want: must be one of returns, most",
        "question.to: must be one of more, fewer",
        "nodes: repaint reads 3 to 12 circles, not 2",
        "nodes: repaint reads circles of two colours, and 1 are shown",
      ],
    ],
    [
      undefined,
      repaint("most"),
      ["scene: repaint reads a scene of a graph, and the task has none"],
    ],
  ];
  for (const [scene, question, problems] of cases)
    assert.deepEqual(refused(scene, question), problems);
  const dot = net("ABC", "AB BC");
  dot.nodes[0]!.color = "red";
  dot.nodes[1]!.look = "dot";
  assert.deepEqual(refused(dot, repaint("most")), [
    "nodes[1].look: repaint paints circles; leave look out",
  ]);
});

test("the longest repainting agrees with playing every way out", () => {
  const next = random(5);
  for (let k = 0; k < 25; k++) {
    const scene = squares(2, 3, next() < 0.5 ? ["AE"] : []);
    for (const nd of scene.nodes as { color?: string }[]) nd.color = next() < 0.5 ? "red" : "blue";
    const index = (id: string) => "ABCDEF".indexOf(id);
    const near = Array.from({ length: 6 }, (_, i) =>
      scene.edges.flatMap((e) =>
        index(e.from) === i ? [index(e.to)] : index(e.to) === i ? [index(e.from)] : [],
      ),
    );
    const start = (scene.nodes as { color?: string }[]).map((nd) => nd.color!);
    for (const to of ["more", "fewer"] as const) {
      const play = (now: string[]): number =>
        Math.max(
          0,
          ...near.flatMap((around, i) => {
            const other = around.filter((j) => now[j] !== now[i]).length;
            const count = to === "more" ? other : around.length - other;
            return 2 * count > around.length
              ? [1 + play(now.with(i, now[i] === "red" ? "blue" : "red"))]
              : [];
          }),
        );
      const most = play(start);
      if (new Set(start).size < 2 || most === 0) continue;
      assert.deepEqual(answer(scene, repaint("most", { to })), number(most));
    }
  }
});

test("two-sides refuses a number told as its least and its most, and finds large ones", () => {
  const sides = (want: string) => ({ ask: "two-sides", want });
  assert.deepEqual(refused(undefined, sides("all"), { each: [5, 3], all: [24, 24] }), [
    "question.want: givens.all tells it already",
  ]);
  assert.deepEqual(answer(undefined, sides("lines"), { each: [5, 3], all: [24, 24] }), {
    number: 45,
  });
  assert.deepEqual(answer(undefined, sides("first"), { each: [1, 100], second: 1000 }), {
    number: 100_000,
  });
  assert.deepEqual(answer(undefined, sides("all"), { each: [100, 99], more: 1000 }), {
    number: 199_000,
  });
});

import assert from "node:assert/strict";
import { test } from "node:test";
import type { GraphScene } from "../src/kinds/graph.ts";
import { SceneError } from "../src/render.ts";
import { type GraphQuestion, graphSolver } from "../src/solve/graph.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { type Proof, unread } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("graph") as GraphScene[];
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("graph", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("graph", scene, question);
  return proof.proved ? proof.answer : proof;
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const truths = [{ truth: true }, { truth: false }];

/** A small scene: nodes on a ring, joined by the edges given as "A-B", "A>B" or "A-B:5". */
function ring(ids: string, edges: string[], more: object = {}): GraphScene {
  const all = [...ids];
  return {
    kind: "graph",
    nodes: all.map((id, i) => ({
      id,
      at: [
        Math.round(2 * (5 + 5 * Math.cos((2 * Math.PI * i) / all.length))) / 2,
        Math.round(2 * (5 + 5 * Math.sin((2 * Math.PI * i) / all.length))) / 2,
      ] as [number, number],
    })),
    edges: edges.map((s) => {
      const [ends, label] = s.split(":");
      const way = ends!.includes(">");
      const [from, to] = ends!.split(way ? ">" : "-") as [string, string];
      return { from, to, ...(way ? { arrow: true } : {}), ...(label ? { label } : {}) };
    }),
    ...more,
  };
}

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, GraphQuestion, unknown][] = [
  [0, { ask: "degree", of: "C" }, { number: 4 }],
  [1, { ask: "shortest", from: "A", to: "F" }, { number: 12 }],
  [2, { ask: "one-stroke" }, { truth: true }],
  [3, { ask: "reach-count", from: "S" }, { number: 4 }],
  [4, { ask: "count-paths", from: "A", to: "B" }, { number: 6 }],
  [5, { ask: "count-edges" }, { number: 10 }],
  [6, { ask: "stroke-ends" }, { text: "A and B" }],
  [7, { ask: "fewest-colours" }, { number: 3 }],
  [8, { ask: "fewest-strokes" }, { number: 2 }],
  [9, { ask: "least-network" }, { number: 15 }],
  [10, { ask: "can-close" }, { number: 4 }],
  [11, { ask: "stroke-ends" }, { text: "anywhere" }],
  [12, { ask: "can-start", at: "K" }, { truth: false }],
  [13, { ask: "fewest-watchers" }, { number: 4 }],
  [14, { ask: "forced-colour", of: "F" }, { text: "red" }],
  [15, { ask: "count-shortest", from: "A", to: "G" }, { number: 6 }],
  [16, { ask: "all-reach" }, { truth: false }],
  [17, { ask: "count-paths", from: "A", to: "F" }, { number: 8 }],
  [18, { ask: "shortest", from: "A", to: "F" }, { number: 9 }],
  [19, { ask: "marked-total" }, { number: 20 }],
  [20, { ask: "least-network" }, { number: 27 }],
  [21, { ask: "fewest-colours" }, { number: 4 }],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value] of asked) {
    const proof = prove("graph", gallery[i], question);
    assert.deepEqual(proof.proved && proof.answer, value, `scene ${i}`);
    assert.deepEqual(unread(graphSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks: [number, unknown[], number][] = [
    [0, numbers(2, 3, 4, 5, 6), 2],
    [1, numbers(11, 12, 13, 14, 15), 1],
    [5, numbers(8, 9, 10, 11, 12), 2],
    [
      6,
      [
        { text: "A and B" },
        { text: "C and E" },
        { text: "D and O" },
        { text: "anywhere" },
        { undecided: true },
      ],
      0,
    ],
    [9, numbers(14, 15, 16, 17, 20), 1],
    [
      14,
      [
        { text: "red" },
        { text: "blue" },
        { text: "green" },
        { text: "yellow" },
        { undecided: true },
      ],
      0,
    ],
    [15, numbers(2, 3, 4, 6, 8), 3],
    [21, numbers(2, 3, 4, 5, 6), 2],
  ];
  for (const [i, options, key] of tasks) {
    const task = { solver: "graph", scene: gallery[i], question: asked[i]![1], options, key };
    for (const turned of turns(task))
      assert.deepEqual(checkTask(turned), [], `scene ${i}: ${JSON.stringify(turned.options)}`);
  }
  const yes = {
    solver: "graph",
    scene: gallery[2],
    question: asked[2]![1],
    options: truths,
    key: 0,
  };
  for (const turned of turns(yes)) assert.deepEqual(checkTask(turned), []);
});

test("strokes: the odd nodes, where a stroke starts, and how many strokes", () => {
  const square = ring("ABCD", ["A-B", "B-C", "C-D", "D-A"]);
  assert.deepEqual(answer(square, { ask: "stroke-ends" }), { text: "anywhere" });
  assert.deepEqual(answer(square, { ask: "can-start", at: "C" }), { truth: true });
  assert.deepEqual(answer(square, { ask: "odd-nodes" }), { number: 0 });
  const kite = ring("ABCD", ["A-B", "B-C", "C-D", "D-A", "A-C"]);
  assert.deepEqual(answer(kite, { ask: "stroke-ends" }), { text: "A and C" });
  assert.deepEqual(answer(kite, { ask: "can-start", at: 2 }), { truth: true });
  assert.deepEqual(answer(kite, { ask: "can-start", at: "B" }), { truth: false });
  assert.deepEqual(answer(kite, { ask: "odd-nodes" }), { number: 2 });
  assert.deepEqual(answer(kite, { ask: "degree", of: 0 }), { number: 3 });
  // Two pieces apart: no one stroke, and a stroke for each.
  const apart = ring("ABCDEF", ["A-B", "B-C", "C-A", "D-E", "E-F"]);
  assert.deepEqual(answer(apart, { ask: "one-stroke" }), { truth: false });
  assert.deepEqual(answer(apart, { ask: "can-start", at: "D" }), { truth: false });
  assert.deepEqual(answer(apart, { ask: "fewest-strokes" }), { number: 2 });
  const none = prove("graph", apart, { ask: "stroke-ends" });
  assert.equal(none.proved, false);
  assert.deepEqual(none.proved ? [] : none.candidates, []);
  // A star of four odd ends needs two strokes.
  assert.deepEqual(answer(ring("ABCDE", ["A-B", "A-C", "A-D", "A-E"]), { ask: "fewest-strokes" }), {
    number: 2,
  });
});

test("routes, reaching, networks, watchers and colours", () => {
  const roads = ring("ABCDE", ["A-B:4", "B-C:4", "A-C:9", "C-D:1", "D-E:1", "A-E:12"]);
  assert.deepEqual(answer(roads, { ask: "shortest", from: "A", to: "E" }), { number: 10 });
  assert.deepEqual(answer(roads, { ask: "count-shortest", from: "A", to: "E" }), { number: 1 });
  assert.deepEqual(answer(roads, { ask: "least-network" }), { number: 10 });
  assert.deepEqual(answer(roads, { ask: "count-edges" }), { number: 6 });
  const ways = ring("ABCD", ["A>B", "B>C", "C>A", "D>A"]);
  assert.deepEqual(answer(ways, { ask: "reach-count", from: "A" }), { number: 2 });
  assert.deepEqual(answer(ways, { ask: "reach-count", from: "D" }), { number: 3 });
  assert.deepEqual(answer(ways, { ask: "all-reach" }), { truth: false });
  const cut = prove("graph", ways, { ask: "shortest", from: "A", to: "D" });
  assert.deepEqual(cut.proved ? cut.answer : cut.why, "no route leads from A to D");
  assert.deepEqual(answer(ways, { ask: "count-paths", from: "A", to: "D" }), { number: 0 });
  // Apart, the nodes have no network to keep and no roads to close.
  const two = ring("ABCD", ["A-B", "C-D"]);
  for (const ask of ["can-close", "least-network"]) {
    const proof = prove("graph", two, { ask });
    assert.deepEqual(
      proof.proved ? proof.answer : proof.why,
      "the edges do not join every node to every other",
    );
  }
  // Two colours chain along a path; with a node white between two colours, it cannot be told.
  const chain = ring("ABCDE", ["A-B", "B-C", "C-D", "D-E"]);
  assert.deepEqual(answer(chain, { ask: "fewest-colours" }), { number: 2 });
  const fixed = structuredClone(chain);
  fixed.nodes[0]!.color = "red";
  assert.deepEqual(answer(fixed, { ask: "forced-colour", of: "E", colours: ["red", "blue"] }), {
    text: "red",
  });
  const open = prove("graph", fixed, {
    ask: "forced-colour",
    of: "E",
    colours: ["red", "blue", "green"],
  });
  assert.equal(open.proved, false);
  assert.deepEqual(open.proved ? [] : open.candidates, [
    { text: "red" },
    { text: "blue" },
    { text: "green" },
  ]);
  // A triangle with two corners coloured, and only those two colours, leaves no colour for the third.
  const triangle = ring("ABC", ["A-B", "B-C", "C-A"]);
  triangle.nodes[0]!.color = "red";
  triangle.nodes[1]!.color = "blue";
  const no = prove("graph", triangle, { ask: "forced-colour", of: "C" });
  assert.deepEqual(no.proved ? no.answer : [no.why, no.candidates], [
    "no colouring keeps every edge between two colours",
    [],
  ]);
  assert.deepEqual(
    answer(ring("ABCDEF", ["A-B", "A-C", "A-D", "A-E", "A-F"]), { ask: "fewest-watchers" }),
    {
      number: 1,
    },
  );
});

// --- against a count of every possibility, on random graphs ----------------------------------------

/** A small random number source, the same every run. */
function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

type Edge = { a: number; b: number; length: number; oneWay: boolean };

function randomGraph(
  next: () => number,
  ways: boolean,
  lengths: boolean,
): { size: number; edges: Edge[] } {
  const size = 3 + Math.floor(next() * 4);
  const edges: Edge[] = [];
  const count = 2 + Math.floor(next() * 7);
  for (let k = 0; k < count; k++) {
    const a = Math.floor(next() * size);
    let b = Math.floor(next() * size);
    if (a === b) b = (b + 1) % size;
    edges.push({
      a,
      b,
      length: lengths ? 1 + Math.floor(next() * 5) : 1,
      oneWay: ways && next() < 0.5,
    });
  }
  return { size, edges };
}

function sceneOf(g: { size: number; edges: Edge[] }): GraphScene {
  const ids = "ABCDEFGH";
  return {
    kind: "graph",
    nodes: Array.from({ length: g.size }, (_, i) => ({
      id: ids[i]!,
      at: [i, 0] as [number, number],
    })),
    edges: g.edges.map((e) => ({
      from: ids[e.a]!,
      to: ids[e.b]!,
      label: String(e.length),
      ...(e.oneWay ? { arrow: true } : {}),
    })),
  };
}

function unlabelled(scene: GraphScene): GraphScene {
  return { ...scene, edges: scene.edges!.map(({ label: _, ...e }) => e) };
}

const solve = (scene: GraphScene, question: GraphQuestion): Proof =>
  graphSolver.solve(scene, question, {});

/** Every trail that takes each edge once, as its start and end. */
function trails(g: { size: number; edges: Edge[] }): [number, number][] {
  const out: [number, number][] = [];
  const used = g.edges.map(() => false);
  const go = (start: number, here: number, left: number) => {
    if (left === 0) {
      out.push([start, here]);
      return;
    }
    g.edges.forEach((e, k) => {
      if (used[k] || (e.a !== here && e.b !== here)) return;
      used[k] = true;
      go(start, e.a === here ? e.b : e.a, left - 1);
      used[k] = false;
    });
  };
  for (let s = 0; s < g.size; s++) go(s, s, g.edges.length);
  return out;
}

/** Every route from a node to another that never comes back, with its length. */
function routes(g: { size: number; edges: Edge[] }, from: number, to: number): number[] {
  const out: number[] = [];
  const seen = new Set([from]);
  const go = (here: number, length: number) => {
    if (here === to) {
      out.push(length);
      return;
    }
    g.edges.forEach((e) => {
      for (const [p, q] of e.oneWay
        ? [[e.a, e.b]]
        : [
            [e.a, e.b],
            [e.b, e.a],
          ]) {
        if (p !== here || seen.has(q!)) continue;
        seen.add(q!);
        go(q!, length + e.length);
        seen.delete(q!);
      }
    });
  };
  go(from, 0);
  return out;
}

test("strokes, colours, watchers and networks agree with a count of every possibility", () => {
  const next = random(35);
  for (let round = 0; round < 300; round++) {
    const g = randomGraph(next, false, true);
    const scene = sceneOf(g);
    const plain = unlabelled(scene);
    const found = trails(g);
    const meets = Array.from({ length: g.size }, (_, i) =>
      g.edges.some((e) => e.a === i || e.b === i),
    );
    const used = { ...plain, nodes: plain.nodes.filter((_, i) => meets[i]) };
    if (used.nodes.length === plain.nodes.length) {
      const one = solve(used, { ask: "one-stroke" });
      assert.deepEqual(one.proved && one.answer, { truth: found.length > 0 }, `round ${round}`);
      for (let s = 0; s < g.size; s++) {
        const can = solve(used, { ask: "can-start", at: s });
        assert.deepEqual(
          can.proved && can.answer,
          { truth: found.some(([a]) => a === s) },
          `round ${round}`,
        );
      }
    }
    // The fewest colours: no colouring with one colour fewer, by trying them all.
    const k = solve(plain, { ask: "fewest-colours" });
    const colours = k.proved && "number" in k.answer ? k.answer.number : 0;
    const proper = (n: number) => {
      for (let code = 0; code < n ** g.size; code++) {
        const c = Array.from({ length: g.size }, (_, i) => Math.floor(code / n ** i) % n);
        if (g.edges.every((e) => c[e.a] !== c[e.b])) return true;
      }
      return false;
    };
    assert.ok(proper(colours) && (colours === 1 || !proper(colours - 1)), `round ${round}`);
    // The watchers: no smaller set of nodes meets every edge.
    const w = solve(plain, { ask: "fewest-watchers" });
    let best = g.size;
    for (let set = 0; set < 1 << g.size; set++)
      if (g.edges.every((e) => (set >> e.a) & 1 || (set >> e.b) & 1)) {
        let size = 0;
        for (let s = set; s > 0; s >>= 1) size += s & 1;
        best = Math.min(best, size);
      }
    assert.deepEqual(w.proved && w.answer, { number: best }, `round ${round}`);
    // The least network: the lightest set of edges, one fewer than the nodes, that joins them all.
    const least = solve(scene, { ask: "least-network" });
    let lightest = Number.POSITIVE_INFINITY;
    for (let set = 0; set < 1 << g.edges.length; set++) {
      const chosen = g.edges.filter((_, k) => (set >> k) & 1);
      if (chosen.length !== g.size - 1) continue;
      const piece = Array.from({ length: g.size }, (_, i) => i);
      const find = (i: number): number => (piece[i] === i ? i : find(piece[i]!));
      for (const e of chosen) piece[find(e.a)] = find(e.b);
      if (new Set(piece.map((_, i) => find(i))).size === 1)
        lightest = Math.min(
          lightest,
          chosen.reduce((s, e) => s + e.length, 0),
        );
    }
    assert.deepEqual(
      least.proved ? least.answer : undefined,
      Number.isFinite(lightest) ? { number: lightest } : undefined,
      `round ${round}`,
    );
  }
});

test("routes and reaching agree with a list of every route, one way or both", () => {
  const next = random(53);
  for (let round = 0; round < 300; round++) {
    const g = randomGraph(next, true, true);
    const scene = sceneOf(g);
    const [from, to] = [0, g.size - 1];
    const all = routes(g, from, to);
    const shortest = solve(scene, { ask: "shortest", from, to });
    const count = solve(scene, { ask: "count-shortest", from, to });
    const paths = solve(unlabelled(scene), { ask: "count-paths", from, to });
    // With every length at least 1, a shortest route never comes back to a node.
    if (all.length === 0) assert.equal(shortest.proved, false, `round ${round}`);
    else {
      const least = Math.min(...all);
      assert.deepEqual(shortest.proved && shortest.answer, { number: least }, `round ${round}`);
      assert.deepEqual(count.proved && count.answer, {
        number: all.filter((l) => l === least).length,
      });
    }
    assert.deepEqual(paths.proved && paths.answer, { number: all.length }, `round ${round}`);
    const reach = Array.from({ length: g.size }, (_, a) =>
      Array.from({ length: g.size }, (_, b) => a === b || routes(g, a, b).length > 0),
    );
    const r = solve(unlabelled(scene), { ask: "reach-count", from });
    assert.deepEqual(r.proved && r.answer, { number: reach[from]!.filter((x) => x).length - 1 });
    const every = solve(unlabelled(scene), { ask: "all-reach" });
    assert.deepEqual(every.proved && every.answer, {
      truth: reach.every((row) => row.every((x) => x)),
    });
  }
});

test("a question that the scene does not fit is refused, saying why", () => {
  const square = ring("ABCD", ["A-B", "B-C", "C-D", "D-A"]);
  const weighted = ring("ABCD", ["A-B:2", "B-C:3", "C-D:4", "D-A:1"]);
  const oneWay = ring("ABCD", ["A>B", "B-C", "C-D", "D-A"]);
  const cases: [unknown, unknown, string[], unknown?][] = [
    [square, { ask: "degree", of: "A" }, ["givens: must be an object"], 3],
    [
      square,
      { ask: "degree", of: "A" },
      ["givens.weights: not a member of the givens of this solver, which takes none"],
      { weights: [] },
    ],
    [
      square,
      { ask: "walk" },
      [
        "question.ask: must be one of degree, count-edges, odd-nodes, one-stroke, stroke-ends, can-start, fewest-strokes, fewest-colours, forced-colour, can-close, fewest-watchers, shortest, count-shortest, count-paths, reach-count, all-reach, least-network, marked-total",
      ],
    ],
    [square, { ask: "degree", of: "Z" }, ["question.of: no node has the id or the name Z"]],
    [square, { ask: "degree", of: 9 }, ["question.of: there is no nodes[9]"]],
    [
      square,
      { ask: "degree", of: true },
      ["question.of: must be a node's id, its name or its index"],
    ],
    [square, { ask: "can-start" }, ["question.at: must be a node's id, its name or its index"]],
    [
      square,
      { ask: "degree", of: "A", to: "B" },
      ["question.to: not a member of a question degree"],
    ],
    [ring("AB", []), { ask: "degree", of: "A" }, ["edges: must hold at least 1"]],
    [
      { ...square, edges: undefined },
      { ask: "count-edges" },
      ["edges: count-edges reads edges, and the scene has none"],
    ],
    [
      oneWay,
      { ask: "degree", of: "A" },
      ["edges[0].arrow: degree reads edges both ways; leave it out"],
    ],
    [
      weighted,
      { ask: "one-stroke" },
      [0, 1, 2, 3].map(
        (i) => `edges[${i}].label: one-stroke reads no lengths; leave the labels out`,
      ),
    ],
    [
      ring("ABC", ["A-B:2", "B-C"]),
      { ask: "shortest", from: "A", to: "C" },
      ["edges: shortest reads lengths; give every edge one, or none"],
    ],
    [
      ring("ABC", ["A-B:x", "B-C:1"]),
      { ask: "least-network" },
      ["edges[0].label: least-network reads it as a length, a whole number"],
    ],
    [
      { ...square, highlight: [0] },
      { ask: "count-edges" },
      ["highlight: count-edges reads no highlight; leave it out"],
    ],
    [
      square,
      { ask: "marked-total" },
      ["highlight: marked-total reads the highlighted edges, and none are"],
    ],
    [
      ring("ABCDE", ["A-B", "B-C", "C-D", "D-A"]),
      { ask: "stroke-ends" },
      ["nodes[4]: no edge meets it; a figure drawn in one stroke has none apart"],
    ],
    [
      {
        ...square,
        nodes: square.nodes.map((nd, i) => (i === 0 ? { ...nd, color: "red" as const } : nd)),
      },
      { ask: "fewest-colours" },
      ["nodes[0].color: fewest-colours colours the nodes itself; draw them white"],
    ],
    [
      square,
      { ask: "forced-colour", of: "A" },
      ["question.colours: the nodes show fewer than two colours; name the colours to use"],
    ],
    [
      {
        ...square,
        nodes: square.nodes.map((nd, i) => (i === 0 ? { ...nd, color: "red" as const } : nd)),
      },
      { ask: "forced-colour", of: "A", colours: ["red", "blue"] },
      ["question.of: the node is coloured already; ask about a white one"],
    ],
    [
      square,
      { ask: "forced-colour", of: "A", colours: ["red"] },
      ["question.colours: must hold at least 2"],
    ],
    [
      square,
      { ask: "forced-colour", of: "A", colours: ["red", "white", "red"] },
      [
        "question.colours[1]: must be a colour of the palette other than white",
        "question.colours: names a colour twice",
      ],
    ],
    [
      {
        ...square,
        nodes: square.nodes.map((nd, i) => (i === 1 ? { ...nd, color: "green" as const } : nd)),
      },
      { ask: "forced-colour", of: "A", colours: ["red", "blue"] },
      ["nodes[1].color: is none of the colours the question names"],
    ],
    [
      {
        ...square,
        nodes: square.nodes.map((nd, i) =>
          i < 2
            ? { ...nd, color: "red" as const }
            : i === 2
              ? { ...nd, color: "blue" as const }
              : nd,
        ),
      },
      { ask: "forced-colour", of: "D" },
      ["edges[0]: joins two red nodes; the colours shown keep the rule"],
    ],
    [
      square,
      { ask: "shortest", from: "A", to: "A" },
      ["question.to: a route leads from one node to another"],
    ],
    [
      square,
      { ask: "count-paths", from: "A" },
      ["question.to: must be a node's id, its name or its index"],
    ],
    [
      square,
      { ask: "reach-count", from: "Q" },
      ["question.from: no node has the id or the name Q"],
    ],
  ];
  for (const [scene, question, problems, givens] of cases)
    assert.deepEqual(refused(scene, question, givens), problems, JSON.stringify(question));
});

test("a task with no scene is refused, and the facts are every node, edge and the highlight", () => {
  assert.deepEqual(graphSolver.check({ ask: "degree", of: "A" }, undefined, undefined), [
    "scene: degree reads a scene of a graph, and the task has none",
  ]);
  assert.equal(graphSolver.solve(undefined, { ask: "count-edges" }, {}).proved, false);
  assert.deepEqual(graphSolver.facts(gallery[19]!), [
    ...gallery[19]!.nodes.map((_, i) => `nodes[${i}]`),
    ...gallery[19]!.edges!.map((_, i) => `edges[${i}]`),
    "highlight",
  ]);
  // A node is named by its id, by the name it shows, or by its place among the nodes.
  const named = ring("ABC", ["A-B", "B-C"]);
  named.nodes[2]!.label = "Z";
  assert.deepEqual(answer(named, { ask: "degree", of: "Z" }), { number: 1 });
  assert.deepEqual(answer(named, { ask: "degree", of: "C" }), { number: 1 });
  assert.deepEqual(answer(named, { ask: "degree", of: 1 }), { number: 2 });
  assert.deepEqual(answer(ring("ABC", ["A-B", "B-C"]), { ask: "reach-count", from: "A" }), {
    number: 2,
  });
});

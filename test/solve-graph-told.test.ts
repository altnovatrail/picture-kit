import assert from "node:assert/strict";
import { test } from "node:test";
import type { GraphScene } from "../src/kinds/graph.ts";
import { SceneError } from "../src/render.ts";
import { canJoin, canJoinTwice } from "../src/solve/graph-told.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import type { Option } from "../src/solve/proof.ts";
import { turns } from "./uses.ts";

const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const texts = (...ts: string[]) => ts.map((text) => ({ text }));
const ask = (question: unknown, givens?: unknown, options: Option[] = [], scene?: unknown) =>
  prove("graph", scene, question, givens, { options });
const answer = (...task: Parameters<typeof ask>) => {
  const proof = ask(...task);
  assert.ok(proof.proved, JSON.stringify([task, proof]));
  return proof.answer;
};
const why = (...task: Parameters<typeof ask>) => {
  const proof = ask(...task);
  assert.ok(!proof.proved, JSON.stringify(proof));
  assert.deepEqual(proof.candidates, []);
  return proof.why;
};
const refused = (...task: Parameters<typeof ask>) => {
  try {
    ask(...task);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const count = { ask: "count-edges" };
const company = { ask: "can-be-degrees" };
const never = { ask: "can-be-degrees", not: true };

test("count-edges with no scene halves the lines told at the points", () => {
  const cases: [unknown, number][] = [
    [{ "lines-at": [4, 4, 3, 3, 2] }, 8],
    [{ points: 10, each: 3 }, 15],
    [{ "lines-at": [6, 9, 5], twice: true }, 10],
    [{ points: 2, each: 3, twice: true }, 3],
    [{ points: 100, each: 99 }, 4950],
    [{ "lines-at": [0, 1, 1], twice: false }, 1],
  ];
  for (const [givens, want] of cases)
    assert.deepEqual(answer(count, givens), { number: want }, JSON.stringify(givens));
  assert.deepEqual(ask(count, { points: 10, each: 3 }).reads, []);
  assert.equal(
    why(count, { points: 9, each: 3 }),
    "the lines at the points add up to 27, and each has two ends",
  );
  const none = "no lines join the points so that so many meet at each";
  assert.equal(why(count, { points: 4, each: 4 }), none);
  assert.equal(why(count, { "lines-at": [6, 9, 5] }), none);
  assert.equal(why(count, { "lines-at": [9, 4, 3], twice: true }), none);
  // As many as all the others together is the most one point can have.
  assert.deepEqual(answer(count, { "lines-at": [7, 4, 3], twice: true }), { number: 7 });
});

test("count-edges refuses givens of no form, and givens beside a scene", () => {
  assert.deepEqual(refused(count), [
    'givens: count-edges with no scene needs the lines at the points, as {"lines-at": [2, 1, 1]} or {"points": 10, "each": 3}',
  ]);
  assert.deepEqual(refused(count, { points: 1, each: 0, twice: 1, of: 2 }), [
    "givens.twice: must be true or false",
    "givens.of: not a member of the givens of count-edges",
    "givens.points: must be from 2 to 100",
    "givens.each: must be from 1 to 99",
  ]);
  assert.deepEqual(refused(count, { "lines-at": [100], points: 3 }), [
    "givens.points: not a member of the givens that lines-at tells",
    "givens.lines-at: must hold at least 2",
    "givens.lines-at[0]: must be from 0 to 99",
  ]);
  assert.deepEqual(refused(count, { points: 2, each: 1 }, [], grid(2, 2)), [
    "givens.points: not a member of the givens of a task with a scene, which takes none",
    "givens.each: not a member of the givens of a task with a scene, which takes none",
  ]);
});

test("can-be-degrees proves the one company offered that can be, or the one that can not", () => {
  const cases: [unknown, unknown, Option[], Option][] = [
    [company, { each: 5 }, numbers(4, 5, 7, 8, 9), { number: 8 }],
    [company, { "lines-at": [6, 5, 4, 3, 2, 1] }, numbers(0, 2, 3, 5, 7), { number: 3 }],
    [never, { each: 3 }, numbers(4, 6, 8, 9, 10), { number: 9 }],
    [
      company,
      { points: 5 },
      texts("4, 3, 3, 2, 2", "4, 4, 3, 2, 2", "4, 4, 4, 1, 1", "5, 3, 2, 2, 2", "3, 3, 3, 3, 3"),
      { text: "4, 3, 3, 2, 2" },
    ],
    [never, { points: 3 }, texts("1, 1, 0", "0, 0, 0", "2, 2, 1"), { text: "2, 2, 1" }],
    [company, { each: 20 }, numbers(20, 1000), { number: 1000 }],
  ];
  for (const [question, givens, options, key] of cases) {
    assert.deepEqual(answer(question, givens, options), key);
    const at = options.findIndex((o) => JSON.stringify(o) === JSON.stringify(key));
    for (const t of turns({ solver: "graph", question, givens, options, key: at }))
      assert.deepEqual(checkTask(t), []);
  }
  assert.equal(
    why(company, { each: 5 }, numbers(6, 7, 8)),
    "more than one number offered can be: 6, 8",
  );
  assert.equal(why(company, { each: 5 }, numbers(5, 7)), "no number offered can be");
  assert.equal(
    why(company, { points: 3 }, texts("1, 1, 0", "0, 1, 1")),
    'more than one list offered can be: "1, 1, 0", "0, 1, 1"',
  );
});

test("can-be-degrees refuses a scene, givens of no form and options it cannot read", () => {
  const two = numbers(6, 8);
  const forms =
    'givens: must be an object with one of each, lines-at and points, as {"each": 5}, {"lines-at": [3, 2, 2]} or {"points": 5}';
  assert.deepEqual(refused(company, undefined, two), [forms]);
  assert.deepEqual(refused(company, { each: 3, points: 5 }, two), [forms]);
  assert.deepEqual(refused(company, { each: 21, twice: true }, two, grid(2, 2)), [
    "scene: can-be-degrees reads no scene; the statement tells it all",
    "givens.twice: not a member of the givens that each tells",
    "givens.each: must be from 1 to 20",
  ]);
  assert.deepEqual(
    refused({ ...company, not: 1 }, { each: 3 }, [...numbers(0, 4.5), ...texts("8")]),
    [
      "question.not: must be true or false",
      "options[2]: must be a number; can-be-degrees reads every option",
      "options[0].number: must be from 1 to 1000",
      "options[1].number: must be a whole number",
    ],
  );
  assert.deepEqual(refused(company, { "lines-at": Array(13).fill(1) }, numbers(1, 1)), [
    "givens.lines-at: must hold at most 12",
    "options: can-be-degrees answers among the numbers offered; offer two or more",
  ]);
  assert.deepEqual(refused(company, { points: 2 }, two), ["givens.points: must be from 3 to 12"]);
  const list = (i: number) =>
    `options[${i}]: must be a text, the lines at each point with a comma and a space between, as "2, 1, 1"`;
  assert.deepEqual(
    refused(company, { points: 3 }, [...texts("2, 1, 1", "2,1,1", "2, 1"), ...numbers(3)]),
    [list(1), "options[2].text: tells 2 points, and there are 3", list(3)],
  );
  assert.deepEqual(refused(company, { points: 3 }, texts("2, 1, 1")), [
    "options: can-be-degrees answers among the lists offered; offer two or more",
  ]);
});

test("the companies agree with drawing every set of lines", () => {
  for (let points = 2; points <= 5; points++) {
    const pairs: [number, number][] = [];
    for (let i = 0; i < points; i++) for (let j = i + 1; j < points; j++) pairs.push([i, j]);
    // Every pair joined by none or one, and by none to three.
    for (const [most, can] of [
      [1, canJoin],
      [3, canJoinTwice],
    ] as const) {
      if (most === 3 && points > 4) continue;
      const drawn = new Set<string>();
      const base = most + 1;
      for (let set = 0; set < base ** pairs.length; set++) {
        const at = Array(points).fill(0);
        pairs.forEach(([i, j], k) => {
          const lines = Math.floor(set / base ** k) % base;
          at[i] += lines;
          at[j] += lines;
        });
        drawn.add(at.join());
      }
      for (let told = 0; told < 6 ** points; told++) {
        const at = Array.from({ length: points }, (_, i) => Math.floor(told / 6 ** i) % 6);
        // Three lines a pair are all a point of three or fewer can take.
        if (most === 3 && Math.max(...at) > 3) continue;
        assert.equal(can(at), drawn.has(at.join()), `${most} ${at.join()}`);
      }
    }
  }
});

/** grid is a town of rows and columns of dots a step apart, without the last few of its dots. */
const grid = (rows: number, cols: number, less = 0): GraphScene => {
  const has = (r: number, c: number) => r < rows && c < cols && r * cols + c < rows * cols - less;
  const id = (r: number, c: number) => "ABCDEFGHIJKLMNOP"[r * cols + c]!;
  const nodes: GraphScene["nodes"] = [];
  const edges: NonNullable<GraphScene["edges"]> = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      if (!has(r, c)) continue;
      nodes.push({ id: id(r, c), at: [2 * c, 2 * r], look: "dot" });
      if (has(r, c + 1)) edges.push({ from: id(r, c), to: id(r, c + 1) });
      if (has(r + 1, c)) edges.push({ from: id(r, c), to: id(r + 1, c) });
    }
  return { kind: "graph", nodes, edges, labels: false };
};
const cover = { ask: "shortest-cover" };
const any = { ask: "shortest-cover", ends: "any" };

test("shortest-cover adds to all the lines the least that joins the odd points in twos", () => {
  const town = grid(3, 5, 1);
  assert.equal(town.edges!.length, 20);
  const blocks = grid(3, 4);
  assert.equal(blocks.edges!.length, 17);
  const cases: [GraphScene, unknown, number][] = [
    [town, cover, 24],
    [town, { ...cover, ends: "same" }, 24],
    [town, any, 22],
    [town, { ...any, from: "A" }, 23],
    [blocks, cover, 22],
    [blocks, any, 19],
    [blocks, { ...any, from: 0 }, 20],
    // No odd point: one stroke comes round by itself, wherever it starts.
    [grid(2, 2), cover, 4],
    [grid(2, 2), any, 4],
    [grid(2, 2), { ...any, from: "C" }, 4],
  ];
  for (const [scene, question, want] of cases)
    assert.deepEqual(answer(question, undefined, [], scene), { number: want });
  const task = {
    solver: "graph",
    scene: town,
    question: cover,
    options: numbers(20, 23, 24, 26, 40),
    key: 2,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});

/** net draws lines between points on two rows, each with its length: "0-1 5, 1-2 3". */
const net = (size: number, lines: string): GraphScene => ({
  kind: "graph",
  nodes: Array.from({ length: size }, (_, i) => ({
    id: "ABCDEF"[i]!,
    at: [
      [0, 0],
      [6, 1],
      [12, 0],
      [0, 10],
      [6, 11],
      [12, 10],
    ][i] as [number, number],
  })),
  edges: lines.split(", ").map((l) => {
    const [, a, b, label] = /^(\d)-(\d) (\d+)$/.exec(l)!;
    return { from: "ABCDEF"[Number(a)]!, to: "ABCDEF"[Number(b)]!, label: label! };
  }),
});

/** walked is the length of the shortest walk along every edge, by trying places and edges walked. */
function walked(scene: GraphScene, from: number[], home: boolean): number {
  const at = new Map(scene.nodes.map((nd, i) => [nd.id, i]));
  const edges = scene.edges!.map((e) => [at.get(e.from)!, at.get(e.to)!, Number(e.label)] as const);
  const all = 2 ** edges.length - 1;
  let best = Number.POSITIVE_INFINITY;
  for (const start of from) {
    const far = new Map([[`${start} 0`, 0]]);
    const todo = [[start, 0, 0] as [number, number, number]];
    while (todo.length > 0) {
      todo.sort((p, q) => q[2] - p[2]);
      const [here, done, length] = todo.pop()!;
      if (far.get(`${here} ${done}`)! < length) continue;
      if (done === all && (!home || here === start)) {
        best = Math.min(best, length);
        break;
      }
      edges.forEach(([a, b, l], k) => {
        if (a !== here && b !== here) return;
        const key = [a === here ? b : a, done | (1 << k)] as const;
        const next = length + l;
        if (next >= (far.get(key.join(" ")) ?? Number.POSITIVE_INFINITY)) return;
        far.set(key.join(" "), next);
        todo.push([...key, next]);
      });
    }
  }
  return best;
}

test("shortest-cover agrees with trying every walk, over nets with lengths", () => {
  const nets = [
    net(4, "0-1 5, 1-3 2, 0-3 9, 1-2 4"),
    net(4, "0-1 1, 1-2 1, 1-3 1"),
    net(5, "0-1 3, 1-2 8, 0-3 2, 1-4 7, 3-4 1, 2-4 6"),
    net(6, "0-1 3, 1-2 3, 3-4 2, 4-5 9, 0-3 4, 1-4 1, 2-5 5"),
    net(6, "0-1 9, 1-2 1, 3-4 1, 4-5 9, 0-3 1, 1-4 7, 2-5 1"),
    net(6, "0-1 2, 1-2 2, 1-3 5, 1-4 3, 1-5 5"),
  ];
  for (const scene of nets) {
    const every = scene.nodes.map((_, i) => i);
    const of = (question: unknown) => answer(question, undefined, [], scene);
    assert.deepEqual(of(cover), { number: walked(scene, [0], true) });
    assert.deepEqual(of(any), { number: walked(scene, every, false) });
    for (const from of every)
      assert.deepEqual(of({ ...any, from }), { number: walked(scene, [from], false) }, `${from}`);
  }
});

test("shortest-cover refuses a net it cannot walk, and ends that do not go together", () => {
  const of = (scene: unknown, question: unknown = cover) => refused(question, undefined, [], scene);
  const two = grid(2, 2);
  assert.deepEqual(of(two, { ...cover, from: "A" }), [
    'question.from: a walk that ends where it began is as long from every node; give from with ends "any"',
  ]);
  assert.deepEqual(of(two, { ...any, from: "Z" }), [
    "question.from: no node has the id or the name Z",
  ]);
  assert.deepEqual(of(two, { ...cover, ends: "both" }), [
    "question.ends: must be one of same, any",
  ]);
  const [first, ...others] = two.edges!;
  assert.deepEqual(of({ ...two, edges: [{ ...first!, arrow: true }, ...others], highlight: [1] }), [
    "edges[0].arrow: shortest-cover reads edges both ways; leave it out",
    "highlight: shortest-cover reads no highlight; leave it out",
  ]);
  assert.deepEqual(of({ ...two, edges: [{ ...first!, label: "2" }, ...others] }), [
    "edges: shortest-cover reads lengths; give every edge one, or none",
  ]);
  assert.deepEqual(of({ ...two, edges: [first!] }), [
    "edges: shortest-cover reads a net in one piece, and this one is in more",
  ]);
  // A point joined to twelve others leaves twelve of them odd; ten are the most.
  const star = (rays: number): GraphScene => ({
    kind: "graph",
    nodes: [
      { id: "O", at: [10, 10], look: "dot" },
      ...Array.from({ length: rays }, (_, k) => {
        const turn = (2 * Math.PI * k) / rays;
        const half = (v: number) => Math.round(2 * (10 + 9 * v)) / 2;
        return {
          id: `${k}`,
          at: [half(Math.cos(turn)), half(Math.sin(turn))] as [number, number],
          look: "dot" as const,
        };
      }),
    ],
    edges: Array.from({ length: rays }, (_, k) => ({ from: "O", to: `${k}` })),
    labels: false,
  });
  assert.deepEqual(of(star(12)), [
    "edges: an odd number of edges meets 12 nodes; shortest-cover joins at most 10 in twos",
  ]);
  assert.deepEqual(answer(cover, undefined, [], star(10)), { number: 20 });
  assert.deepEqual(refused(cover), [
    "scene: shortest-cover reads a scene of a graph, and the task has none",
  ]);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { checkTask, prove } from "../src/solve/index.ts";
import { refusals, told } from "./uses.ts";

/** Places on a circle, joined as pairs of their numbers from 1. */
const net = (places: number, pairs: readonly (readonly [number, number])[]) => ({
  kind: "graph",
  nodes: Array.from({ length: places }, (_, i) => {
    const turn = (2 * Math.PI * i) / places;
    const at = [turn, turn - Math.PI / 2].map((t) => Math.round(18 * Math.cos(t) + 20) / 2);
    return { id: String(i + 1), at };
  }),
  edges: pairs.map(([a, b]) => ({ from: String(a), to: String(b) })),
});
const row = (n: number) =>
  net(
    n,
    Array.from({ length: n - 1 }, (_, i) => [i + 1, i + 2] as const),
  );
const seven = {
  kind: "graph",
  nodes: [
    ...[1, 2, 3, 4, 5].map((i) => ({ id: String(i), at: [2 * i - 2, 0] })),
    { id: "6", at: [2, 2] },
    { id: "7", at: [6, 2] },
  ],
  edges: ["12", "23", "34", "45", "26", "47"].map(([from, to]) => ({ from, to })),
};
const sure = (scene: unknown, givens?: object) =>
  told("hide", { ask: "sure-looks" }, givens, scene);
const catches = (scene: unknown, givens?: object) =>
  told("hide", { ask: "can-catch" }, givens, scene);

test("sure-looks gives the fewest looks of the best plan", () => {
  assert.deepEqual(
    [2, 3, 4, 5, 6].map((n) => sure(row(n))),
    [2, 2, 4, 6, 8],
  );
  assert.equal(sure(row(6), { looks: 2 }), 3);
  assert.equal(sure(row(2), { looks: 2 }), 1);
  assert.equal(sure(seven), 6);
  assert.equal(sure(seven, { looks: 1, stays: false }), 6);
});

test("no plan is sure in a ring, or where the hidden one may stay", () => {
  const ring = net(5, [
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 1],
  ]);
  assert.equal(sure(ring), "no plan is sure to find it");
  assert.equal(catches(ring), false);
  assert.equal(catches(row(5)), true);
  for (const n of [2, 3, 6]) assert.equal(catches(row(n), { stays: true }), false);
  assert.equal(catches(row(4), { stays: true, looks: 2 }), true);
});

test("may-be counts the places left when the next look comes", () => {
  const after = (...places: (string | number)[]) => ({ ask: "may-be", after: places });
  assert.equal(told("hide", after("2", "3"), undefined, row(6)), 5);
  const lettered = JSON.parse(
    JSON.stringify(row(6)).replace(/"(\d)"/g, (_, i) => `"${"ABCDEFG"[i - 1]}"`),
  );
  assert.equal(told("hide", after(1, 2), undefined, lettered), 5);
  // Where the places show numbers, the index 1 is the second place and its name the first one's.
  assert.deepEqual(refusals("hide", after(0, 1), undefined, row(6)), [
    "question.after[1]: 1 may mean nodes 0 and 1, counted from 0, by the id, the name or the index; name the place so that it means one",
  ]);
  assert.equal(told("hide", after("2"), undefined, row(3)), 1);
  assert.equal(told("hide", after("2"), { stays: true }, row(3)), 3);
  const caught = told("hide", after("2", "2"), undefined, row(3));
  assert.equal(caught, "it would have been found by then");
  const named = row(3);
  const cellar = { ...named, nodes: named.nodes.map((nd, i) => ({ ...nd, label: "ABC"[i] })) };
  assert.equal(told("hide", after("B"), undefined, cellar), 1);
});

test("the answers are those of every plan against every way the hidden one can go", () => {
  const nets = [
    net(3, [
      [1, 2],
      [2, 3],
    ]),
    net(3, [
      [1, 2],
      [2, 3],
      [3, 1],
    ]),
    net(4, [
      [1, 2],
      [1, 3],
      [1, 4],
    ]),
    net(4, [
      [1, 2],
      [2, 3],
      [3, 4],
    ]),
    net(4, [
      [1, 2],
      [3, 4],
    ]),
  ];
  const most = 4;
  for (const [i, scene] of nets.entries())
    for (const stays of [false, true])
      for (const looks of [1, 2]) {
        const n = scene.nodes.length;
        const on = Array.from({ length: n }, (_, a) => [
          ...(stays ? [a] : []),
          ...scene.edges.flatMap((e) =>
            e.from === String(a + 1)
              ? [Number(e.to) - 1]
              : e.to === String(a + 1)
                ? [Number(e.from) - 1]
                : [],
          ),
        ]);
        const opened = Array.from({ length: n }, (_, a) => a).flatMap((a) =>
          looks === 1 ? [[a]] : Array.from({ length: n - a }, (_, d) => [a, a + d]),
        );
        /** escapes tells whether some way from a place misses every look of a plan. */
        const escapes = (at: number, plan: readonly number[][]): boolean => {
          if (plan.length === 0) return true;
          return !plan[0]!.includes(at) && on[at]!.some((to) => escapes(to, plan.slice(1)));
        };
        let plans: number[][][] = [[]];
        let least: number | undefined;
        for (let k = 1; k <= most && least === undefined; k++) {
          plans = plans.flatMap((p) => opened.map((look) => [...p, look]));
          const holds = plans.some((p) => on.every((_, at) => !escapes(at, p)));
          if (holds) least = k;
        }
        const found = sure(scene, { looks, stays });
        const said = typeof found === "number" && found <= most ? found : undefined;
        assert.equal(said, least, `net ${i}, looks ${looks}, stays ${stays}`);
      }
});

test("hide refuses a net it cannot read", () => {
  const ask = { ask: "sure-looks" };
  assert.deepEqual(refusals("hide", ask), [
    "scene: sure-looks reads a scene of graph, its places and lines, and the task has none",
  ]);
  const odd = {
    kind: "graph",
    nodes: [
      { id: "A", at: [0, 0] },
      { id: "B", at: [4, 0] },
      { id: "C", at: [8, 0] },
      { id: "D", at: [8, 4] },
    ],
    edges: [
      { from: "A", to: "B", arrow: true },
      { from: "B", to: "C", label: "5" },
    ],
    highlight: [0],
  };
  assert.deepEqual(refusals("hide", ask, undefined, odd), [
    "edges[0].arrow: sure-looks reads lines that go both ways",
    "edges[1].label: sure-looks reads no lengths; leave the labels out",
    "highlight: sure-looks reads the places and the lines alone",
    "nodes[3]: no line leads on from this place",
  ]);
  assert.deepEqual(refusals("hide", ask, undefined, row(11)), [
    "nodes: sure-looks reads at most 10 places",
  ]);
  assert.deepEqual(refusals("hide", ask, 5, row(3)), [
    'givens: must be an object, as {"stays": true}',
  ]);
  assert.deepEqual(refusals("hide", ask, { looks: 3, stays: 1, days: 2 }, row(3)), [
    "givens.days: not a member of the givens of hide",
    "givens.stays: must be true or false",
    "givens.looks: must be from 1 to 2",
  ]);
  const after = { ask: "may-be", after: ["2", "9", 7] };
  assert.deepEqual(refusals("hide", after, { looks: 2 }, row(3)), [
    "givens.looks: may-be looks into one place at a time; leave it out",
    "question.after[1]: no node has the id, the name or the index 9",
    "question.after[2]: no node has the id, the name or the index 7",
  ]);
  assert.deepEqual(refusals("hide", { ask: "may-be" }, undefined, row(3)), [
    "question.after: must be a list",
  ]);
});

test("every place and line is read, and the gate proves the key", () => {
  const proof = prove("hide", row(3), { ask: "sure-looks" });
  assert.deepEqual(proof.reads, ["nodes[0]", "nodes[1]", "nodes[2]", "edges[0]", "edges[1]"]);
  const options = [3, 5, 6, 7, 10].map((number) => ({ number }));
  const task = { solver: "hide", scene: seven, question: { ask: "sure-looks" }, options, key: 2 };
  assert.deepEqual(checkTask(task), []);
});

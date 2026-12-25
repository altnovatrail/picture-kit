import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { graph, nodeNames } from "../src/kinds/graph.ts";
import {
  bezier,
  layout,
  middleOf,
  pairOf,
  part,
  radiusOf,
  sideOf,
  tangent,
  toCurve,
} from "../src/kinds/graph-parts.ts";
import { tongueOf } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { check, describe, render } from "../src/render.ts";
import { drawnWords, examples, latin, uses } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  graph.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = graph.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: nodes, edges, arrows, labels, names, highlights. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

const towns: Obj = {
  kind: "graph",
  water: true,
  nodes: [
    { id: "A", at: [0, 0], look: "place.house" },
    { id: "B", at: [6, 0], look: "place.island", label: "Isle" },
    { id: "C", at: [6, 5], look: "dot" },
    { id: "D", at: [0, 5], color: "red" },
  ],
  edges: [
    { from: "A", to: "B", style: "bridge", label: "3" },
    { from: "B", to: "C", arrow: true, color: "blue" },
    { from: "C", to: "D", style: "dashed", bend: 1 },
    { from: "D", to: "C", label: "?", bend: 1 },
    { from: "A", to: "D", label: "4" },
  ],
  highlight: [0, 4],
};

const plain: Obj = {
  kind: "graph",
  nodes: [
    { id: "P", at: [0, 0] },
    { id: "Q", at: [4, 0], color: "green" },
    { id: "R", at: [2, 3], label: "?" },
  ],
  edges: [
    { from: "P", to: "Q" },
    { from: "Q", to: "R" },
    { from: "R", to: "P" },
  ],
};

function variant(base: Obj, change: (s: Obj) => void): Obj {
  const s = structuredClone(base);
  change(s);
  return s;
}

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("graph") as Obj[];
  assert.ok(scenes.length >= 22);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 650 && a.height <= 520, `example ${i}: ${a.width} by ${a.height}`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("every node, edge, arrow, label, name and highlight is drawn once", () => {
  const svg = paint(towns).svg;
  assert.equal(drawn(svg, "node"), 4);
  assert.equal(drawn(svg, "edge"), 5);
  assert.equal(drawn(svg, "arrow"), 1);
  assert.equal(drawn(svg, "label"), 3);
  // Names stand beside the house, the island and the dot; the circle shows its own inside.
  assert.equal(drawn(svg, "name"), 3);
  assert.equal(drawn(svg, "highlight"), 2);
  assert.equal(uses(svg, "1f3e0"), 1);
  assert.equal(uses(svg, "1f3dd"), 1);
  for (const words of [">3<", ">4<", ">?<", ">Isle<", ">A<", ">C<", ">D<"])
    assert.ok(svg.includes(words), words);
  // The water lies under everything, and a bridge is a deck between two rails.
  assert.ok(svg.indexOf('fill="#cfe9fb"') < svg.indexOf('class="highlight"'));
  assert.ok(svg.includes('stroke-dasharray="2 5"'));
  assert.ok(svg.includes('stroke-dasharray="9 7"'));
  const three = paint(plain).svg;
  assert.equal(drawn(three, "node"), 3);
  assert.equal(drawn(three, "edge"), 3);
  assert.equal(drawn(three, "name"), 0);
  assert.ok(three.includes(">?</text>"));
});

test("the curves leave each node at its rim, and an arc bends to its own side", () => {
  const lay = layout(
    [
      { id: "A", at: [0, 0] },
      { id: "B", at: [5, 0], look: "dot" },
    ],
    [
      { from: "A", to: "B" },
      { from: "A", to: "B", bend: 1 },
      { from: "B", to: "A", bend: 1 },
    ],
  );
  assert.deepEqual(lay.problems, []);
  const a = lay.at.get("A")!;
  const b = lay.at.get("B")!;
  const [line, left, right] = lay.curves as [
    (typeof lay.curves)[0],
    (typeof lay.curves)[0],
    (typeof lay.curves)[0],
  ];
  const ends = part(line);
  assert.ok(Math.abs(Math.hypot(ends.a.x - a.x, ends.a.y - a.y) - (19 + 4)) < 1);
  assert.ok(Math.abs(Math.hypot(ends.b.x - b.x, ends.b.y - b.y) - (7 + 4)) < 1);
  // Seen from A, the first arc rises above the line, and the one from B back to A falls below it.
  assert.ok(middleOf(left).y < a.y - 20);
  assert.ok(middleOf(right).y > a.y + 20);
  assert.equal(sideOf({ from: "A", to: "B", bend: 1 }), 1);
  assert.equal(sideOf({ from: "B", to: "A", bend: 1 }), -1);
  assert.equal(pairOf({ from: "B", to: "A" }), pairOf({ from: "A", to: "B" }));
  // The piece of a curve keeps to the curve.
  const piece = part(left);
  const mid = bezier(piece.a, piece.c, piece.b, 0.5);
  assert.ok(toCurve(mid, left) < 0.5);
  const t = tangent(line.a, line.c, line.b, 0.5);
  assert.ok(Math.abs(t.x - 1) < 1e-9 && Math.abs(t.y) < 1e-9);
  assert.equal(radiusOf({ id: "X", at: [0, 0], look: "fruit.apple" }), 22);
  assert.deepEqual(nodeNames(towns as never), ["A", "Isle", "C", "D"]);
});

test("the words say every node, edge, mark, way and highlight", () => {
  assert.equal(
    graph.describe(towns),
    "4 points on the water: a house A, an island Isle, C and D (red). 5 edges: a bridge between A and Isle, marked 3; a blue line from Isle to C, one way; a dashed line between C and D; a line between D and C, marked with a question mark; a line between A and D, marked 4. Highlighted, the edges between A and Isle, and A and D.",
  );
  assert.equal(
    graph.describe(plain),
    "3 points: P, Q (green) and a question mark. 3 lines: between P and Q; between Q and the question mark; between the question mark and P.",
  );
  assert.equal(
    graph.describe({
      kind: "graph",
      nodes: [
        { id: "A", at: [0, 0], look: "nature.tree" },
        { id: "B", at: [5, 0], look: "nature.tree", label: "?" },
      ],
    }),
    "2 places: a tree A and a tree with a question mark. No lines join them.",
  );
  assert.match(
    graph.describe({
      kind: "graph",
      nodes: [
        { id: "A", at: [0, 0] },
        { id: "B", at: [5, 0] },
      ],
      edges: [{ from: "A", to: "B", style: "bridge" }],
    }),
    /1 bridge: between A and B\.$/,
  );
});

test("every limit refuses with its path", () => {
  const two = {
    kind: "graph",
    nodes: [
      { id: "A", at: [0, 0] },
      { id: "B", at: [5, 0] },
    ],
  };
  const ab = { from: "A", to: "B" };
  const cases: [Obj, string][] = [
    [{ ...two, colour: "red" }, "scene.colour: not a member of this kind"],
    [{ ...two, water: "yes" }, "water: must be true or false"],
    [{ kind: "graph", nodes: [{ id: "A", at: [0, 0] }] }, "nodes: must hold at least 2"],
    [
      {
        kind: "graph",
        nodes: Array.from({ length: 17 }, (_, i) => ({ id: `N${i}`, at: [i, 0] })),
      },
      "nodes: must hold at most 16",
    ],
    [
      { ...two, nodes: ["A", two.nodes[1]] },
      'nodes[0]: must be a node, as {"id": "A", "at": [0, 0]}',
    ],
    [
      { ...two, nodes: [{ id: "A", at: [0, 0], size: 2 }, two.nodes[1]] },
      "nodes[0].size: not a member of a node",
    ],
    [
      { ...two, nodes: [{ id: "ABCD", at: [0, 0] }, two.nodes[1]] },
      "nodes[0].id: at most 3 characters",
    ],
    [
      { ...two, nodes: [two.nodes[0], { id: "A", at: [5, 0] }] },
      'nodes[1].id: "A" names another node too',
    ],
    [
      { ...two, nodes: [{ id: "A", at: [0] }, two.nodes[1]] },
      "nodes[0].at: must be a place [x, y], as [3, 2]",
    ],
    [
      { ...two, nodes: [{ id: "A", at: [0, 0.3] }, two.nodes[1]] },
      "nodes[0].at[1]: must be a number from 0 to 20, in steps of a half",
    ],
    [
      { ...two, nodes: [{ id: "A", at: [21, 0] }, two.nodes[1]] },
      "nodes[0].at[0]: must be a number from 0 to 20, in steps of a half",
    ],
    [
      { ...two, nodes: [{ id: "A", at: [0, 0], look: "house" }, two.nodes[1]] },
      'nodes[0].look: "house" is not an object of the list',
    ],
    [
      { ...two, nodes: [{ id: "A", at: [0, 0], label: "Town" }, two.nodes[1]] },
      "nodes[0].label: at most 3 characters",
    ],
    [
      { ...two, nodes: [{ id: "A", at: [0, 0], look: "dot", label: "Westminster" }, two.nodes[1]] },
      "nodes[0].label: at most 10 characters",
    ],
    [
      { ...two, nodes: [{ id: "A", at: [0, 0], look: "dot", color: "red" }, two.nodes[1]] },
      "nodes[0].color: only a circle has a colour",
    ],
    [
      { ...two, nodes: [{ id: "A", at: [0, 0], color: "teal" }, two.nodes[1]] },
      "nodes[0].color: must be a colour",
    ],
    [
      { ...two, nodes: [two.nodes[0], { id: "B", at: [5, 0], label: "A" }] },
      "nodes[1]: the name A shows on another node too",
    ],
    [{ ...two, edges: [] }, "edges: must hold at least 1"],
    [{ ...two, edges: ["A-B"] }, 'edges[0]: must be an edge, as {"from": "A", "to": "B"}'],
    [{ ...two, edges: [{ ...ab, width: 2 }] }, "edges[0].width: not a member of an edge"],
    [{ ...two, edges: [{ from: "A", to: "Z" }] }, "edges[0].to: must name a node by its id: A, B"],
    [{ ...two, edges: [{ from: "A", to: "A" }] }, "edges[0].to: an edge joins two different nodes"],
    [{ ...two, edges: [{ ...ab, label: "123456" }] }, "edges[0].label: at most 5 characters"],
    [{ ...two, edges: [{ ...ab, arrow: 1 }] }, "edges[0].arrow: must be true or false"],
    [{ ...two, edges: [{ ...ab, bend: 3 }] }, "edges[0].bend: must be from -2 to 2"],
    [
      { ...two, edges: [{ ...ab, style: "rail" }] },
      "edges[0].style: must be one of line, bridge, dashed",
    ],
    [{ ...two, edges: [{ ...ab, color: "teal" }] }, "edges[0].color: must be a colour"],
    [
      { ...two, edges: [ab, { from: "B", to: "A" }] },
      "edges[1].bend: lies on edges[0], which joins the same nodes; bend one of them to another side",
    ],
    [
      {
        ...two,
        edges: [ab, { ...ab, bend: 1 }, { ...ab, bend: -1 }, { ...ab, bend: 2 }],
      },
      "edges[3]: at most three edges join one pair of nodes",
    ],
    [{ ...two, highlight: [0] }, "highlight[0]: there are no edges to highlight"],
    [{ ...two, edges: [ab], highlight: [1] }, "highlight[0]: must be from 0 to 0"],
    [{ ...two, edges: [ab], highlight: [0, 0] }, "highlight[1]: edges[0] is highlighted twice"],
    [{ ...two, edges: [ab], highlight: [] }, "highlight: must hold at least 1"],
  ];
  for (const [scene, problem] of cases)
    assert.ok(refuse(scene).includes(problem), `${problem}\n${refuse(scene).join("\n")}`);
});

test("the layout refuses what it cannot draw well: crowded nodes, edges through nodes, covered tags", () => {
  const row = (more: object) => ({
    kind: "graph",
    nodes: [
      { id: "A", at: [0, 0] },
      { id: "B", at: [4, 0] },
      { id: "C", at: [8, 0] },
    ],
    ...more,
  });
  assert.deepEqual(refuse(row({ edges: [{ from: "A", to: "C" }] })), [
    "edges[0]: runs through B, which it does not join; move B, bend the edge, or join through B with two edges",
  ]);
  // Bent, the same edge passes over B.
  assert.deepEqual(refuse(row({ edges: [{ from: "A", to: "C", bend: 2 }] })), []);
  assert.deepEqual(
    refuse({
      kind: "graph",
      nodes: [
        { id: "A", at: [0, 0] },
        { id: "B", at: [0.5, 0] },
        { id: "C", at: [20, 14] },
      ],
    }),
    ["nodes[1].at: stands too close to A at this scale; keep the places further apart"],
  );
  const short = refuse({
    kind: "graph",
    nodes: [
      { id: "A", at: [0, 0], look: "dot" },
      { id: "B", at: [1, 0], look: "dot" },
      { id: "C", at: [12, 0], look: "dot" },
    ],
    edges: [{ from: "A", to: "B", label: "12345" }],
  });
  assert.ok(
    short.includes("edges[0]: A and B stand too close for an edge with a label"),
    short.join("\n"),
  );
  // Two labels in the middle of two crossing edges overlap, and each covers the other's edge.
  const crossing = refuse({
    kind: "graph",
    nodes: [
      { id: "A", at: [0, 0] },
      { id: "B", at: [6, 6] },
      { id: "C", at: [6, 0] },
      { id: "D", at: [0, 6] },
    ],
    edges: [
      { from: "A", to: "B", label: "5" },
      { from: "C", to: "D", label: "7" },
    ],
  });
  assert.deepEqual(crossing, [
    "edges[0].label: its tag covers edges[1]",
    "edges[1].label: its tag overlaps the tag of edges[0]",
    "edges[1].label: its tag covers edges[0]",
  ]);
  // A tag in the middle of a short edge between big things covers one of them.
  const covered = refuse({
    kind: "graph",
    nodes: [
      { id: "A", at: [0, 0] },
      { id: "B", at: [3, 0] },
      { id: "C", at: [1.5, 0.5], look: "dot" },
      { id: "D", at: [9, 9] },
    ],
    edges: [{ from: "A", to: "B", label: "10" }],
  });
  assert.ok(covered.includes("edges[0].label: its tag covers C"), covered.join("\n"));
  // A dot hemmed in on every side has no room for its name.
  const hemmed = refuse({
    kind: "graph",
    nodes: [
      { id: "X", at: [4, 4], look: "dot" },
      { id: "A", at: [4, 3] },
      { id: "B", at: [4, 5] },
      { id: "C", at: [3, 4] },
      { id: "D", at: [5, 4] },
      { id: "E", at: [3, 3] },
      { id: "F", at: [5, 5] },
      { id: "G", at: [3, 5] },
      { id: "H", at: [5, 3] },
      { id: "Z", at: [0, 0] },
      { id: "Y", at: [8, 8] },
    ],
  });
  assert.ok(
    hemmed.includes("nodes[0]: no room for the name X beside it; move it or its neighbours apart"),
    hemmed.join("\n"),
  );
  // A scene that fails its members is not laid out.
  assert.deepEqual(refuse(variant(towns, (s) => ((s.edges as Obj[])[0]!.to = "Z"))), [
    "edges[0].to: must name a node by its id: A, B, C, D",
  ]);
});

test("labels: false leaves out the names beside dots, and the words keep them", () => {
  // Four slanting lines at a dot leave no room for its name.
  const across: Obj = {
    kind: "graph",
    nodes: [
      { id: "1", at: [0, 0], look: "dot" },
      { id: "2", at: [3, 0], look: "dot" },
      { id: "3", at: [1.5, 1.5], look: "dot" },
      { id: "4", at: [0, 3], look: "dot" },
      { id: "5", at: [3, 3], color: "red" },
    ],
    edges: ["1-3", "2-3", "3-4", "3-5", "1-2", "4-5"].map((e) => ({ from: e[0], to: e[2] })),
  };
  const bare = { ...across, labels: false };
  const { svg } = paint(bare);
  assert.equal(drawn(svg, "name"), 0);
  assert.equal(drawn(svg, "node"), 5);
  // The circle keeps its own.
  assert.deepEqual(drawnWords(svg), ["5"]);
  assert.equal(graph.describe(bare), graph.describe(across));
  assert.match(graph.describe(bare), /^5 points: 1, 2, 3, 4 and 5 \(red\)\. 6 lines: /);
  assert.equal(paint({ ...plain, labels: true }).svg, paint(plain).svg);
  assert.deepEqual(refuse({ ...plain, labels: "no" }), ["labels: must be true or false"]);
});

const ru = { lang: "ru", texts: { Isle: "Остров", Hut: "Избушка" } } as const;

test("the words say every node, edge, mark, way and highlight in Russian", () => {
  assert.equal(
    describe(towns, ru),
    "4 точки на воде: дом A, остров Остров, C и D (красная). 5 соединений: мост A – Остров, с подписью 3; синяя линия Остров → C, только в одну сторону; пунктирная линия C – D; линия D – C, со знаком вопроса; линия A – D, с подписью 4. Выделено: A – Остров и A – D.",
  );
  assert.equal(
    describe(plain, ru),
    "3 точки: P, Q (зелёная) и знак вопроса. 3 линии: P – Q; Q – знак вопроса; знак вопроса – P.",
  );
  assert.equal(
    describe(
      {
        kind: "graph",
        nodes: [
          { id: "A", at: [0, 0], look: "nature.tree" },
          { id: "B", at: [5, 0], look: "nature.tree", label: "?" },
        ],
      },
      ru,
    ),
    "2 места: дерево A и дерево со знаком вопроса. Линий между ними нет.",
  );
  const pair = (edge: object) => ({
    kind: "graph",
    nodes: [
      { id: "A", at: [0, 0], look: "dot" },
      { id: "B", at: [5, 0], look: "dot" },
    ],
    edges: [{ from: "A", to: "B", ...edge }],
  });
  assert.match(describe(pair({ style: "bridge" }), ru), /^2 точки: A и B\. 1 мост: A – B\.$/);
  assert.match(
    describe(pair({ style: "dashed", color: "red", label: "25 m" }), ru),
    / 1 пунктирная линия: красная A – B, с подписью 25 м\.$/,
  );
});

test("every example draws and says itself in Russian, on a phone's sheet too, its words legible", () => {
  for (const [i, scene] of examples("graph").entries())
    for (const sheet of ["wide", "narrow"] as const) {
      const at = `example ${i}, ${sheet}`;
      assert.deepEqual(check(scene, { ...ru, sheet }), [], at);
      const said = render(scene, noto, { ...ru, sheet });
      assert.deepEqual(latin(said.alt), [], at);
      assert.deepEqual(latin(drawnWords(said.svg).join(" ")), [], at);
      const pen = new Pen(new Set(), tongueOf({ ...ru, sheet }));
      const { width } = graph.draw(scene as Obj, pen);
      if (pen.least < Number.POSITIVE_INFINITY)
        assert.ok((pen.least * 358) / Math.max(358, width) >= 9, at);
    }
});

test("the names and labels a scene writes are drawn in Russian, and refused where they do not fit", () => {
  const drawnRu = render(towns, noto, ru).svg;
  assert.deepEqual(drawnWords(drawnRu).sort(), ["3", "4", "?", "A", "C", "D", "Остров"].sort());
  const hut = {
    ...plain,
    nodes: [{ id: "P", at: [0, 0], label: "Hut" }, ...(plain.nodes as Obj[]).slice(1)],
  };
  assert.deepEqual(check(hut), []);
  assert.deepEqual(check(hut, ru), ["nodes[0].label: at most 3 characters, with its labels in ru"]);
  const row = {
    kind: "graph",
    nodes: ["X", "Y", "Z"].map((id, i) => ({ id, at: [2 * i, 0], look: "dot" })),
    edges: [
      { from: "X", to: "Y", label: "Hut" },
      { from: "Y", to: "Z" },
    ],
  };
  assert.deepEqual(check(row), []);
  assert.deepEqual(check(row, { lang: "ru", texts: { Hut: "Большая избушка" } }), [
    "edges[0]: X and Y stand too close for an edge with a label, with its labels in ru",
    "edges[0].label: its tag covers X, with its labels in ru",
    "edges[0].label: its tag covers Y, with its labels in ru",
  ]);
  assert.match(check(towns, { lang: "ru" })[0]!, /"Isle": no words in ru/);
});

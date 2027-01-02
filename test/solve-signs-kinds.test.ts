import assert from "node:assert/strict";
import { test } from "node:test";
import type { GraphScene } from "../src/kinds/graph.ts";
import { checkTask } from "../src/solve/index.ts";
import { asker, lot, offers, pictures, turns } from "./uses.ts";

const { found, left, refused } = asker("signs");
const ask = (want: string, of?: string) => ({
  ask: "two-kinds",
  want,
  ...(of === undefined ? {} : { of }),
});

/** graphOf draws circles round a ring, and the arrows "A-B", is a knight, and "A~B", is a liar. */
function graphOf(circles: number, arrows: string): GraphScene {
  const names = [..."ABCDEFGHIJKLMNOP"].slice(0, circles);
  return {
    kind: "graph",
    nodes: names.map((id, i) => ({
      id,
      at: [
        Math.round(20 + 20 * Math.cos((2 * Math.PI * i) / circles)) / 2,
        Math.round(20 + 20 * Math.sin((2 * Math.PI * i) / circles)) / 2,
      ],
    })),
    edges: arrows.split(" ").map((a) => ({
      from: a[0]!,
      to: a[2]!,
      arrow: true,
      ...(a[1] === "~" ? { style: "dashed" as const } : {}),
    })),
  };
}

const friends = {
  kind: "signs",
  look: "people",
  layout: "row",
  rule: "knights-liars",
  items: [
    { label: "Ada", thing: "person.girl", says: { is: "liar", of: "Ben" } },
    { label: "Ben", thing: "person.boy", says: { is: "liar", of: "Cem" } },
    { label: "Cem", thing: "person.boy", says: { is: "knight", of: "Dot" } },
    { label: "Dot", thing: "person.girl", says: { is: "liar", of: "Eli" } },
    { label: "Eli", thing: "person.boy", says: { is: "liar", of: "Ada" } },
  ],
};

test("two-kinds parts those who speak of one another, whoever lies", () => {
  assert.equal(found(ask("fewer"), undefined, friends), 2);
  assert.equal(found(ask("can"), undefined, friends), true);
  assert.equal(found(ask("like", "Ada"), undefined, friends, offers("Ben", "Dot", "Eli")), "Dot");
  const task = {
    solver: "signs",
    scene: friends,
    question: ask("like", "Ben"),
    options: offers("Ada", "Cem", "Dot", "Eli").options,
    key: 3,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  // The place a sentence names is the same as the label of who stands there.
  const places = structuredClone(friends);
  places.items[0]!.says = { is: "liar", of: "right" };
  assert.equal(found(ask("fewer"), undefined, places), 2);
  // Round a ring all say the same sentence.
  const opposite = {
    ...friends,
    layout: "ring",
    items: ["A", "B", "C", "D"].map((label) => ({ label })),
    all: { is: "liar", of: "opposite" },
  };
  assert.equal(found(ask("fewer"), undefined, opposite), 2);
});

test("two-kinds reads arrows: a line is a knight, a dashed one a liar", () => {
  const nine = graphOf(9, "A~B B~C C-D D~E E-F F~G G~H H~I I-A");
  // B and C and D: sides A, B other, C and D like A, E and F other, G like, H other, I like A.
  const all = ["B", "C", "D", "E", "F", "G", "H", "I"];
  assert.deepEqual(
    all.filter(
      (name) => found(ask("like", "A"), undefined, nine, offers(name, ...["B", "E"])) === name,
    ),
    ["C", "D", "G", "I"],
  );
  assert.equal(found(ask("fewer"), undefined, nine), 4);
  const facts = checkTask({
    solver: "signs",
    scene: nine,
    question: ask("fewer"),
    options: offers(3, 4, 5).options,
    key: 1,
  });
  assert.deepEqual(facts, []);
  const odd = graphOf(3, "A~B B~C C~A");
  assert.equal(found(ask("can"), undefined, odd), false);
  assert.equal(found(ask("fewer"), undefined, odd), "the sentences cannot all be said");
  // Everybody is alike: nobody is in the smaller kind.
  assert.equal(found(ask("fewer"), undefined, graphOf(3, "A-B B-C C-A")), 0);
});

test("two-kinds proves nothing where the sentences fall apart or two options fit", () => {
  // Who is like A says nothing of D and E, but the smaller kind may be 1 or 2 of five.
  const apart = graphOf(5, "A~B B~C D-E");
  assert.deepEqual(left(ask("fewer"), undefined, apart), [1, 2]);
  assert.equal(found(ask("like", "A"), undefined, apart, offers("B", "C", "D")), "C");
  const chain = graphOf(4, "A-B B-C C~D");
  assert.match(
    String(found(ask("like", "A"), undefined, chain, offers("B", "C", "D"))),
    /^more than one name offered can be/,
  );
  assert.equal(
    found(ask("like", "D"), undefined, chain, offers("B", "C")),
    "no name offered can be",
  );
});

test("two-kinds counts round a ring with no scene, and picks the ring with so many liars", () => {
  assert.equal(found(ask("can"), { ring: 11, liar: 7 }), false);
  assert.equal(found(ask("can"), { ring: 11, liar: 0 }), true);
  assert.equal(found(ask("can"), { ring: 1000, liar: 1000 }), true);
  assert.equal(found(ask("count"), { ring: 11 }, undefined, offers(3, 5, 6, 7, 9)), 6);
  assert.match(String(found(ask("count"), { ring: 11 }, undefined, offers(3, 4, 6))), /: 4, 6$/);
  const rings = [
    graphOf(5, "A~B B~C C~D D~E E~A"),
    graphOf(5, "A-B B-C C-D D-E E-A"),
    graphOf(5, "A~B B-C C~D D-E E-A"),
    graphOf(5, "A~B B~C C-D D-E E-A"),
  ];
  const task = {
    solver: "signs",
    question: ask("ring"),
    givens: { liars: 2 },
    ...pictures(rings),
    key: 2,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  assert.equal(
    found(ask("ring"), { liars: 3 }, undefined, pictures([...rings, rings[2]!])),
    "there can be just 3 in several pictures: C, E",
  );
  assert.equal(
    found(ask("ring"), { liars: 2 }, undefined, pictures(rings.slice(0, 2))),
    "in no picture there can be just 2",
  );
});

test("two-kinds agrees with a count of every way to be a knight or a liar", () => {
  const next = lot(7);
  for (let round = 0; round < 300; round++) {
    const size = 3 + next(5);
    const names = [..."ABCDEFG"].slice(0, size);
    const arrows = names.flatMap((from, i) => {
      if (i > 0 && next(4) === 0) return [];
      const to = names[(i + 1 + next(size - 1)) % size]!;
      return [`${from}${next(2) ? "~" : "-"}${to}`];
    });
    // Two arrows between two circles lie on each other unless one is bent.
    const scene = graphOf(size, arrows.join(" "));
    scene.edges!.forEach((e, i) => {
      if (scene.edges!.some((o, k) => k < i && o.from === e.to && o.to === e.from)) e.bend = 1;
    });
    const ways = Array.from({ length: 2 ** size }, (_, bits) =>
      names.map((_n, i) => ((bits >> i) & 1) === 1),
    ).filter((knight) =>
      arrows.every((a) => {
        const truth = knight[names.indexOf(a[2]!)] === (a[1] === "-");
        return knight[names.indexOf(a[0]!)] === truth;
      }),
    );
    const label = arrows.join(" ");
    assert.equal(found(ask("can"), undefined, scene), ways.length > 0, label);
    if (ways.length === 0) continue;
    const fewer = new Set(
      ways.map((w) => Math.min(w.filter(Boolean).length, w.filter((k) => !k).length)),
    );
    const answer = [...fewer].sort((a, b) => a - b);
    if (answer.length === 1) assert.equal(found(ask("fewer"), undefined, scene), answer[0], label);
    else assert.deepEqual(left(ask("fewer"), undefined, scene), answer, label);
    const others = names.slice(1);
    const sure = others.filter((_, i) => ways.every((w) => w[0] === w[i + 1]));
    const like = found(ask("like", "A"), undefined, scene, offers(...others));
    if (sure.length === 1) assert.equal(like, sure[0], label);
    else assert.match(String(like), /name offered can be/, label);
  }
});

test("two-kinds refuses what it does not read, each with its path", () => {
  const plain = graphOf(3, "A~B B~C");
  const bad = (scene: unknown, want = "fewer", givens?: object, offer = {}) =>
    refused(ask(want), givens, scene, offer);
  assert.deepEqual(refused({ ask: "two-kinds", want: "most" }, undefined, plain), [
    "question.want: must be one of like, fewer, can, count, ring",
  ]);
  const edge = (more: object) => ({
    ...plain,
    edges: [{ from: "A", to: "B", arrow: true, ...more }],
  });
  assert.deepEqual(bad(edge({ arrow: false })), [
    "edges[0].arrow: must be true; the arrow goes from who speaks to whom he names",
  ]);
  assert.deepEqual(bad(edge({ style: "bridge" })), [
    'edges[0].style: must be line, "is a knight", or dashed, "is a liar"',
  ]);
  assert.deepEqual(bad(edge({ label: "5" })), [
    "edges[0].label: two-kinds reads no label of a line",
  ]);
  assert.deepEqual(bad({ ...plain, edges: undefined }), [
    "edges: nobody says anything; draw the arrows",
  ]);
  assert.deepEqual(bad(graphOf(3, "A~B A~C")), ["edges[1].from: A speaks of another already"]);
  assert.deepEqual(bad({ ...plain, highlight: [0] }), [
    "highlight: two-kinds reads the circles and the arrows alone",
  ]);
  assert.deepEqual(bad({ ...graphOf(2, "A~B"), edges: [{ from: "A", to: "B", arrow: true }] }), [
    "nodes: two-kinds reads 3 to 16 circles",
  ]);
  const dots = { ...plain, nodes: plain.nodes.map((n) => ({ ...n, look: "dot" })) };
  assert.equal(bad(dots)[0], "nodes[0].look: two-kinds reads circles, each with a name");
  assert.deepEqual(bad(plain, "fewer", { ring: 3 }), [
    "givens.ring: not a member of the givens of two-kinds with a scene, which takes none",
  ]);
  assert.deepEqual(bad(plain, "count"), ["scene: two-kinds, want count, reads none"]);
  assert.match(bad(undefined, "fewer")[0]!, /^scene: two-kinds, want fewer, reads who speaks/);
  assert.deepEqual(refused(ask("fewer", "A"), undefined, plain), [
    "question.of: goes with want like alone",
  ]);
  assert.deepEqual(refused(ask("like", "Z"), undefined, plain, offers("A", "Y")), [
    "question.of: must be a name of the scene: A, B, C",
    "options[1].text: is no name of the scene",
  ]);
  assert.deepEqual(refused(ask("like", "A"), undefined, plain, { options: [{ text: "A" }] }), [
    "options[0].text: is the one named in question.of",
    "options: two-kinds, want like, answers among the names offered; offer two",
  ]);
  assert.deepEqual(bad(undefined, "can", { ring: 5, liar: 6 }), [
    "givens.liar: must be from 0 to 5",
  ]);
  assert.deepEqual(
    bad(undefined, "can", { ring: 5, liars: 2 })[0],
    "givens.liars: not a member of the givens of two-kinds, want can",
  );
  assert.deepEqual(bad(undefined, "count", { ring: 2 }, offers(1, 2)), [
    "givens.ring: must be from 3 to 1000",
  ]);
  assert.deepEqual(bad(undefined, "ring", { liars: 2 }), [
    "choices: two-kinds, want ring, answers among picture options; give two or more",
  ]);
  const line = { kind: "line", style: "row", things: [{ card: "1" }, { card: "2" }] };
  assert.deepEqual(bad(undefined, "ring", { liars: 2 }, pictures([plain, line])), [
    "choices[1]: two-kinds, want ring, reads scenes of graph",
  ]);
  assert.deepEqual(bad(undefined, "ring", { liars: 2 }, pictures([plain, graphOf(3, "A~B A~C")])), [
    "choices[1].edges[1].from: A speaks of another already",
  ]);
  const grid = { kind: "grid", cells: [["1", "2"]] };
  assert.deepEqual(bad(grid), [
    "scene.kind: two-kinds reads a scene of graph or signs, not one of grid",
  ]);
  assert.deepEqual(refused({ ask: "which", are: "liars" }, undefined, plain), [
    "scene.kind: which reads a scene of signs, not one of graph",
  ]);
  assert.deepEqual(refused(ask("can"), 5), ["givens: must be an object"]);
  assert.deepEqual(bad({ ...friends, liars: 2 }), [
    "liars: two-kinds reads what is said of others alone",
  ]);
  const counted = structuredClone(friends) as { items: { says: object }[] };
  counted.items[1]!.says = { liars: 3 };
  assert.deepEqual(bad(counted), [
    'items[1].says: two-kinds reads one sentence of another, as {"is": "liar", "of": "B"}',
  ]);
  const signs = {
    kind: "signs",
    rule: "one-true",
    items: ["A", "B"].map((label, i) => ({ label, says: { is: "liar", of: "BA"[i] } })),
  };
  assert.deepEqual(bad(signs), [
    "rule: two-kinds reads knights and liars, knights-liars, not one-true",
  ]);
});

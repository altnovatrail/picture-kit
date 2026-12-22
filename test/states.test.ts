import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import {
  captionsOf,
  graphOf,
  rowOf,
  rulesOf,
  type StatesScene,
  states,
  symbolsOf,
  symWord,
} from "../src/kinds/states.ts";
import {
  after,
  countsAfter,
  fewest,
  type Graph,
  growing,
  keyOf,
  labelled,
  longest,
  madeIn,
  nextRows,
  type Rules,
  reach,
  rowAfter,
  stepAll,
  strips,
  writes,
} from "../src/kinds/states-parts.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin, uses } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  states.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = states.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: states, ends, arrows, labels, the start, cards, items. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

function variant(base: Obj, change: (s: Obj & Record<string, never>) => void): Obj {
  const s = structuredClone(base);
  change(s as never);
  return s;
}

const card = (c: string) => ({ card: c });
const bead = (b: string) => ({ ball: b });

/** Four letters in a ring, a start, an end with a loop. */
const ring: Obj = {
  kind: "states",
  states: [card("A"), card("B"), card("C"), card("D")],
  arrows: [
    { from: 0, to: 1 },
    { from: 1, to: 2 },
    { from: 2, to: 0 },
    { from: 1, to: 3 },
    { from: 3, to: 3 },
  ],
  start: 0,
  ends: [3],
};

/** A machine of three states that reads binary digits, a strip with one hidden. */
const machine: Obj = {
  kind: "states",
  states: [card("A"), card("B"), card("C")],
  arrows: [
    { from: 0, to: 0, label: card("0") },
    { from: 0, to: 1, label: card("1") },
    { from: 1, to: 0, label: card("1") },
    { from: 1, to: 2, label: card("0") },
    { from: 2, to: 1, label: card("0") },
    { from: 2, to: 2, label: card("1") },
  ],
  start: 0,
  ends: [0],
  strip: [card("1"), card("1"), { ask: true }, card("0")],
};

/** Pictures at places of a grid, no start and no end. */
const map: Obj = {
  kind: "states",
  states: ["place.house", "nature.tree", "place.tent"],
  places: [
    [0, 0],
    [1, 0],
    [1, 1],
  ],
  arrows: [
    { from: 0, to: 1 },
    { from: 1, to: 2 },
    { from: 2, to: 0 },
  ],
};

/** Cards of fruit in mode "one", the start row and the goal row. */
const fruit: Obj = {
  kind: "states",
  rules: [
    { from: ["fruit.apple"], to: ["fruit.pear", "fruit.pear"] },
    { from: ["fruit.pear", "fruit.pear"], to: ["fruit.lemon"] },
  ],
  word: ["fruit.apple", "fruit.apple"],
  strip: ["fruit.lemon", "fruit.lemon"],
};

/** Cards of beads in mode "all", one of them turning a bead into nothing. */
const beads: Obj = {
  kind: "states",
  rules: [
    { from: [bead("red")], to: [bead("red"), bead("blue")] },
    { from: [bead("blue")], to: [] },
  ],
  mode: "all",
  word: [bead("red"), bead("red")],
};

/** A strip alone: a picture option. */
const option: Obj = { kind: "states", strip: [card("A"), card("B"), card("A")] };

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("states") as Obj[];
  assert.ok(scenes.length >= 14);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("every state, ring, arrow, label, start, card and item is drawn once", () => {
  const a = paint(ring).svg;
  assert.equal(drawn(a, "state"), 4);
  assert.equal(drawn(a, "end"), 1);
  assert.equal(drawn(a, "arrow"), 5);
  assert.equal(drawn(a, "label"), 0);
  assert.equal(drawn(a, "start"), 1);
  for (const letter of ["A", "B", "C", "D", "start"]) assert.ok(a.includes(`>${letter}</text>`));
  assert.ok(
    a.includes(">A walk follows the arrows and writes the letter of each state it passes.</text>"),
  );
  assert.ok(a.includes(">Start at the start arrow and end at a double ring.</text>"));
  const b = paint(machine).svg;
  assert.equal(drawn(b, "state"), 3);
  assert.equal(drawn(b, "arrow"), 6);
  assert.equal(drawn(b, "label"), 6);
  assert.equal(drawn(b, "item"), 4);
  assert.ok(b.includes(">?</text>"));
  assert.ok(
    b.includes(">A walk follows the arrows and writes the letter on each arrow it takes.</text>"),
  );
  const c = paint(map).svg;
  assert.equal(drawn(c, "state"), 3);
  assert.equal(drawn(c, "start") + drawn(c, "end"), 0);
  assert.equal(uses(c, "1f3e0"), 1);
  assert.ok(!c.includes("Start at"));
  const d = paint(fruit).svg;
  assert.equal(drawn(d, "rule"), 2);
  assert.equal(drawn(d, "item"), 4);
  assert.equal(uses(d, "1f34e"), 1 + 2);
  assert.equal(uses(d, "1f350"), 2 + 2);
  assert.equal(uses(d, "1f34b"), 1 + 2);
  for (const words of ["Start:", "Goal:", "Each step uses one card at one place of the row."])
    assert.ok(d.includes(`>${words}</text>`), words);
  const e = paint(beads).svg;
  assert.equal(drawn(e, "rule"), 2);
  assert.equal(drawn(e, "item"), 2);
  assert.ok(e.includes(">nothing</text>"));
  assert.ok(e.includes(">Each step changes every bead of the row at once, by its card.</text>"));
  // Beads of a row hang on a thread.
  assert.equal(e.split("<line").length - 1, 2 + 1);
  const f = paint(option);
  assert.equal(drawn(f.svg, "item"), 3);
  assert.equal(f.height, 12 + 44 + 12);
});

test("the states stand in a ring clockwise from the left, or at their places, and loops point out", () => {
  const two = paint({
    kind: "states",
    states: [card("A"), card("B")],
    arrows: [
      { from: 0, to: 1 },
      { from: 1, to: 0 },
    ],
  }).svg;
  const at = [...two.matchAll(/class="state" cx="([\d.]+)" cy="([\d.]+)"/g)].map((m) => [
    Number(m[1]),
    Number(m[2]),
  ]);
  // The first at the left, the second at the right, on one level, 200 apart.
  assert.equal(at[0]![1], at[1]![1]);
  assert.equal(Math.round(at[1]![0]! - at[0]![0]!), 200);
  // Arrows both ways bend apart: two curves.
  assert.equal(two.split('class="arrow" d="M').length - 1, 2);
  assert.equal((two.match(/Q/g) ?? []).length, 2);
  const grid = paint(map).svg;
  const spots = [...grid.matchAll(/class="state" cx="([\d.]+)" cy="([\d.]+)"/g)].map((m) => [
    Number(m[1]),
    Number(m[2]),
  ]);
  assert.equal(Math.round(spots[1]![0]! - spots[0]![0]!), 130);
  assert.equal(Math.round(spots[2]![1]! - spots[1]![1]!), 130);
  assert.equal(spots[2]![0], spots[1]![0]);
  // A loop is a curve of its own.
  assert.equal((paint(ring).svg.match(/class="arrow" d="M[^"]*C/g) ?? []).length, 1);
});

test("the words say every state, arrow, label, start, end, card, row and strip", () => {
  assert.equal(
    states.describe(ring),
    "A diagram of 4 states and 5 arrows. The states, clockwise round a ring, are A, B, C and D. Arrows go from A to B, from B to C, from C to A, from B to D and from D to itself. The start arrow points to A. D has a double ring. Written beneath: a walk follows the arrows and writes the letter of each state it passes. Start at the start arrow and end at a double ring.",
  );
  assert.equal(
    states.describe(machine),
    "A diagram of 3 states and 6 arrows. The states, clockwise round a ring, are A, B and C. Arrows go from A to itself, labelled 0, from A to B, labelled 1, from B to A, labelled 1, from B to C, labelled 0, from C to B, labelled 0 and from C to itself, labelled 1. The start arrow points to A. A has a double ring. Written beneath: a walk follows the arrows and writes the letter on each arrow it takes. Start at the start arrow and end at a double ring. Beneath, a strip of 4: 1, 1, ?, 0.",
  );
  assert.equal(
    states.describe(map),
    "A diagram of 3 states and 3 arrows. The states are a house, a tree and a tent. Arrows go from the house to the tree, from the tree to the tent and from the tent to the house. Written beneath: each step follows one arrow.",
  );
  assert.equal(
    states.describe(fruit),
    "2 cards of rules: apple becomes pear, pear; pear, pear becomes lemon. The row starts as apple, apple. Each step uses one card at one place of the row. The goal row: lemon, lemon.",
  );
  assert.equal(
    states.describe(beads),
    "2 cards of rules: red bead becomes red bead, blue bead; blue bead becomes nothing. The row starts as red bead, red bead. Each step changes every bead of the row at once, by its card.",
  );
  assert.equal(states.describe(option), "A strip of 3: A, B, A.");
  const two = variant(ring, (s) => Object.assign(s, { ends: [2, 3] }));
  assert.ok(states.describe(two).includes("C and D have a double ring."));
  const coloured = {
    kind: "states",
    states: [
      { card: "A", color: "red" },
      { shape: "star", color: "yellow" },
    ],
    arrows: [{ from: 0, to: 1, label: "animal.cat" }],
  };
  assert.ok(
    states
      .describe(coloured)
      .includes(
        "The states, clockwise round a ring, are A on red and a yellow star. Arrows go from A on red to the yellow star, labelled cat.",
      ),
  );
  assert.deepEqual(captionsOf(coloured as unknown as StatesScene), [
    "A walk follows the arrows and writes the picture on each arrow it takes.",
  ]);
  assert.equal(symWord({ ball: "green" }), "green bead");
  // The words never fill the strip's "?".
  assert.ok(!states.describe(machine).includes("1, 1, 0, 0"));
});

test("a walk through pictures with no strip writes nothing: each step follows one arrow", () => {
  const walk = {
    kind: "states",
    states: ["thing.house", "nature.tree", "thing.tent"],
    arrows: [
      { from: 0, to: 1 },
      { from: 1, to: 2 },
      { from: 2, to: 0 },
    ],
    start: 0,
  } as unknown as StatesScene;
  assert.deepEqual(captionsOf(walk), ["Each step follows one arrow.", "Start at the start arrow."]);
  assert.deepEqual(captionsOf(walk, "ru"), [
    "Каждый шаг — по одной стрелке.",
    "Путь начинается у стрелки «старт».",
  ]);
  const written = { ...walk, strip: ["thing.house", { ask: true }] } as unknown as StatesScene;
  assert.match(captionsOf(written)[0]!, /writes the picture of each state/);
});

test("a ring with no start and one double ring says where a walk stopped, not what it writes", () => {
  const stopped = variant(map, (s) => Object.assign(s, { ends: [2] }));
  const stoppedWords = "A walk followed the arrows and stopped at the double ring.";
  assert.deepEqual(captionsOf(stopped as unknown as StatesScene), [stoppedWords]);
  assert.ok(drawnWords(render(stopped, noto).svg).join(" ").includes("stopped at the double ring"));
  assert.ok(
    states
      .describe(stopped)
      .endsWith("Written beneath: a walk followed the arrows and stopped at the double ring."),
  );
  assert.deepEqual(captionsOf(stopped as unknown as StatesScene, "ru"), [
    "Путь шёл по стрелкам и остановился в двойном кружке.",
  ]);
  // A start, two double rings, a state two arrows leave, labels, a strip or two rings keep the
  // words of a walk that writes.
  const label = (s: Obj) =>
    (s.arrows as unknown as Obj[]).forEach((a, k) => {
      a.label = card(String(k));
    });
  const twoRings = {
    kind: "states",
    states: [card("A"), card("B"), card("C"), card("D")],
    arrows: [
      { from: 0, to: 1 },
      { from: 1, to: 0 },
      { from: 2, to: 3 },
      { from: 3, to: 2 },
    ],
    ends: [0],
  };
  for (const other of [
    variant(stopped, (s) => Object.assign(s, { start: 0 })),
    variant(stopped, (s) => Object.assign(s, { ends: [1, 2] })),
    variant(stopped, label),
    variant(stopped, (s) => Object.assign(s, { strip: ["place.house", { ask: true }] })),
    twoRings,
    variant(stopped, (s) => (s.arrows as unknown as unknown[]).push({ from: 0, to: 2 })),
  ])
    assert.notDeepEqual(captionsOf(other as unknown as StatesScene), [stoppedWords]);
});

test("kept words a step of mode all by the symbols its cards change, and refuses where none stays", () => {
  const reds = {
    kind: "states",
    rules: [{ from: [bead("red")], to: [bead("red"), bead("blue")] }],
    mode: "all",
    kept: true,
    word: [bead("red"), bead("green")],
  };
  assert.deepEqual(captionsOf(reds as unknown as StatesScene), [
    "Each step changes every red bead of the row at once, by its card.",
    "The rest of the row stays as it is.",
  ]);
  assert.deepEqual(captionsOf(reds as unknown as StatesScene, "ru"), [
    "За каждый шаг все красные бусины ряда сразу меняются по своей карточке.",
    "Остальное в ряду не меняется.",
  ]);
  const two = variant(reds, (s) =>
    (s.rules as unknown as unknown[]).push({ from: [bead("blue")], to: [bead("green")] }),
  );
  // Too long for one line, the rule takes two.
  assert.deepEqual(captionsOf(two as unknown as StatesScene), [
    "Each step changes at once, by its card,",
    "every red bead and blue bead of the row.",
    "The rest of the row stays as it is.",
  ]);
  assert.deepEqual(captionsOf(two as unknown as StatesScene, "ru"), [
    "За каждый шаг сразу меняются по своим карточкам",
    "все красные бусины и синие бусины ряда.",
    "Остальное в ряду не меняется.",
  ]);
  const apples = {
    kind: "states",
    rules: [{ from: ["fruit.apple"], to: ["fruit.pear"] }],
    mode: "all",
    kept: true,
    word: ["fruit.apple", "fruit.lemon"],
  };
  assert.equal(
    captionsOf(apples as unknown as StatesScene, "ru")[0],
    "За каждый шаг все яблоки ряда сразу меняются по своей карточке.",
  );
  // Six cards would name too much for one line: the words say what kind of symbol they start from.
  const six = {
    kind: "states",
    rules: ["red", "blue", "green", "yellow", "orange", "purple"].map((c) => ({
      from: [bead(c)],
      to: [bead(c), bead(c)],
    })),
    mode: "all",
    kept: true,
    word: [bead("red"), bead("pink")],
  };
  assert.deepEqual(
    captionsOf(six as unknown as StatesScene)[0],
    "Each step changes at once every bead a card starts from, by its card.",
  );
  assert.deepEqual(
    captionsOf(six as unknown as StatesScene, "ru")[0],
    "За каждый шаг сразу меняются все бусины, с которых начинается карточка.",
  );
  assert.ok(render(six, noto).width <= 640);
  assert.ok(drawnWords(render(reds, noto).svg).join(" ").includes("The rest of the row stays"));
  assert.ok(states.describe(reds).includes("Each step changes every red bead of the row"));
  // A word or a card's side that no card starts from is what stays; with none, kept is refused.
  assert.deepEqual(refuse(variant(beads, (s) => Object.assign(s, { kept: true }))), [
    "kept: a card starts from every symbol the row can hold, so none stays; leave it out",
  ]);
  assert.deepEqual(refuse(variant(reds, (s) => Object.assign(s, { kept: false }))), [
    "kept: must be true, or left out",
  ]);
  assert.deepEqual(refuse(variant(fruit, (s) => Object.assign(s, { kept: true }))), [
    'kept: says what a step of mode "all" keeps; set mode "all"',
  ]);
  assert.deepEqual(refuse(variant(ring, (s) => Object.assign(s, { kept: true }))), [
    "kept: belongs to cards of rules, and the scene has none",
  ]);
});

test("the walks of a diagram: what they write, the fewest, the longest, the count, the place after", () => {
  const g = graphOf(ring as unknown as StatesScene);
  assert.equal(labelled(g), false);
  assert.equal(writes(g, ["card A", "card B", "card D"]), true);
  assert.equal(
    writes(g, ["card A", "card B", "card C", "card A", "card B", "card D", "card D"]),
    true,
  );
  assert.equal(writes(g, ["card A", "card B", "card C"]), false);
  assert.equal(writes(g, ["card B", "card D"]), false);
  assert.equal(fewest(g), 3);
  assert.deepEqual(longest(g, 1000), { most: 3, stopped: false });
  assert.deepEqual(strips(g, 4, 1000), { count: 1, stopped: false });
  assert.deepEqual(strips(g, 6, 1000), { count: 2, stopped: false });
  assert.equal(strips(g, 6, 3).stopped, true);
  assert.equal(longest(g, 2).stopped, true);
  const m = graphOf(machine as unknown as StatesScene);
  assert.equal(labelled(m), true);
  // 1100 is twelve, a multiple of three; 1110 is not.
  assert.equal(writes(m, ["card 1", "card 1", "card 0", "card 0"]), true);
  assert.equal(writes(m, ["card 1", "card 1", "card 1", "card 0"]), false);
  assert.equal(fewest(m), 0);
  // Two digits that make a multiple of three, 00 and 11.
  assert.equal(strips(m, 2, 1000).count, 2);
  assert.deepEqual(
    symbolsOf(machine as unknown as StatesScene).map((t) => keyOf(t)),
    ["card 0", "card 1"],
  );
  const loop: Graph = {
    looks: ["a", "b", "c", "d"],
    arrows: [
      { from: 0, to: 1 },
      { from: 1, to: 2 },
      { from: 2, to: 3 },
      { from: 3, to: 1 },
    ],
    start: 0,
  };
  assert.deepEqual(
    [1, 2, 3, 4, 5, 10, 1000000].map((n) => after(loop, n)),
    [1, 2, 3, 1, 2, 1, 1],
  );
  const stuck: Graph = { looks: ["a", "b"], arrows: [{ from: 0, to: 0 }], start: 0, ends: [1] };
  assert.equal(fewest(stuck), undefined);
  assert.deepEqual(longest(stuck, 100), { stopped: false });
});

test("the rows of cards: the next rows, a step of all, the search, the counts", () => {
  const r = rulesOf(fruit as unknown as StatesScene);
  const start = rowOf((fruit as unknown as StatesScene).word!);
  assert.deepEqual(nextRows(r, start), [
    ["fruit.pear", "fruit.pear", "fruit.apple"],
    ["fruit.apple", "fruit.pear", "fruit.pear"],
  ]);
  assert.equal(growing(r), false);
  const lemons = ["fruit.lemon", "fruit.lemon"];
  assert.deepEqual(reach(r, start, [lemons], 24, 1000), {
    steps: [4],
    pruned: false,
    stopped: false,
  });
  assert.deepEqual(reach(r, start, [["fruit.lemon"]], 24, 1000).steps, [undefined]);
  assert.equal(reach(r, start, [lemons], 24, 2).stopped, true);
  assert.deepEqual(madeIn(r, start, 2, 1000), { count: 3, stopped: false });
  assert.deepEqual(madeIn(r, start, 2, 1), { count: 0, stopped: true });
  // A card that only grows rows lets the search leave longer rows, and it stays sound.
  const grow: Rules = { cards: [{ from: ["a"], to: ["a", "b"] }], mode: "one" };
  assert.deepEqual(reach(grow, ["a"], [["a", "b", "b"], ["b"]], 24, 1000), {
    steps: [2, undefined],
    pruned: false,
    stopped: false,
  });
  // A card that shrinks rows and one that grows them: a row too long to follow is pruned.
  const both: Rules = {
    cards: [
      { from: ["a"], to: ["a", "a"] },
      { from: ["a", "a"], to: ["b"] },
    ],
    mode: "one",
  };
  assert.equal(reach(both, ["a"], [["c"]], 4, 1000).pruned, true);
  const all = rulesOf(beads as unknown as StatesScene);
  const two = rowOf((beads as unknown as StatesScene).word!);
  assert.deepEqual(stepAll(all, ["ball red", "ball blue", "card x"]), [
    "ball red",
    "ball blue",
    "card x",
  ]);
  assert.deepEqual(rowAfter(all, two, 3, 24), ["ball red", "ball blue", "ball red", "ball blue"]);
  assert.equal(
    rowAfter({ cards: [{ from: ["a"], to: ["a", "a"] }], mode: "all" }, ["a"], 5, 24),
    undefined,
  );
  assert.deepEqual(
    [...countsAfter(all, two, 3)!.entries()],
    [
      ["ball red", 2],
      ["ball blue", 2],
    ],
  );
  const double: Rules = { cards: [{ from: ["a"], to: ["a", "a"] }], mode: "all" };
  assert.equal(countsAfter(double, ["a"], 52)!.get("a"), 2 ** 52);
  assert.equal(countsAfter(double, ["a"], 54), undefined);
  // In mode "all" the rows go one way: met, gone round a loop, too long, or too many.
  assert.deepEqual(
    reach(all, two, [["ball red", "ball blue", "ball red", "ball blue"]], 24, 100).steps,
    [1],
  );
  assert.deepEqual(reach(all, two, [["ball blue"]], 24, 100), {
    steps: [undefined],
    pruned: false,
    stopped: false,
  });
  assert.deepEqual(reach(double, ["a"], [["b"]], 24, 100), {
    steps: [undefined],
    pruned: false,
    stopped: false,
  });
  const halving: Rules = {
    cards: [
      { from: ["a"], to: ["a", "a"] },
      { from: ["b"], to: [] },
    ],
    mode: "all",
  };
  assert.equal(reach(halving, ["a", "b"], [["b"]], 4, 100).pruned, true);
  assert.equal(reach(halving, ["a", "b"], [["b"]], 24, 2).stopped, true);
});

test("every limit refuses with its path", () => {
  const arrow = (base: Obj, k: number, change: Obj) =>
    variant(base, (s) => Object.assign((s.arrows as unknown as Obj[])[k]!, change));
  const rule = (base: Obj, k: number, change: Obj) =>
    variant(base, (s) => Object.assign((s.rules as unknown as Obj[])[k]!, change));
  const set = (base: Obj, change: Obj) => variant(base, (s) => Object.assign(s, change));
  const cases: [Obj, string][] = [
    [set(ring, { colour: 1 }), "scene.colour: not a member of this kind"],
    [set(ring, { rules: [] }), "rules: a scene is a diagram of states or cards of rules, not both"],
    [{ kind: "states", start: 0 }, "start: belongs to a diagram, and the scene has no states"],
    [set(fruit, { places: [] }), "places: belongs to a diagram, and the scene has no states"],
    [set(ring, { mode: "all" }), "mode: belongs to cards of rules, and the scene has none"],
    [{ kind: "states" }, "scene: must hold states, rules or a strip"],
    [set(ring, { states: [card("A")] }), "states: must hold at least 2"],
    [
      set(ring, { states: "ABCDEFGHI".split("").map((c) => card(c)) }),
      "states: must hold at most 8",
    ],
    [
      set(ring, { states: [card("A"), "fruit.plum", card("C"), card("D")] }),
      'states[1]: "fruit.plum" is not an object of the list',
    ],
    [
      set(ring, { states: [card("A"), { weight: "1 kg" }, card("C"), card("D")] }),
      "states[1]: a symbol is a card, an object id, a ball or a shape",
    ],
    [
      set(ring, { states: [card("A"), card("ABC"), card("C"), card("D")] }),
      "states[1].card: at most 2 characters",
    ],
    [
      set(ring, { states: [card("A"), { ball: "red", label: "1" }, card("C"), card("D")] }),
      "states[1].label: a symbol shows no label; use a card for a letter",
    ],
    [
      set(ring, { states: [card("A"), card("B"), card("A"), card("D")] }),
      "states[2]: shows the same symbol as states[0]; give each state its own",
    ],
    [set(map, { places: [[0, 0]] }), "places: must hold at least 3"],
    [
      set(map, { places: [[0, 0], [1], [1, 1]] }),
      "places[1]: must be a place [x, y] of the grid, as [2, 1]",
    ],
    [
      set(map, {
        places: [
          [0, 0],
          [5, 0],
          [1, 1],
        ],
      }),
      "places[1][0]: must be from 0 to 4",
    ],
    [
      set(map, {
        places: [
          [0, 0],
          [1, 4],
          [1, 1],
        ],
      }),
      "places[1][1]: must be from 0 to 3",
    ],
    [
      set(map, {
        places: [
          [0, 0],
          [0, 0],
          [1, 1],
        ],
      }),
      "places[1]: is the place of states[0] too",
    ],
    [set(ring, { arrows: [] }), "arrows: must hold at least 1"],
    [
      set(ring, {
        arrows: Array.from({ length: 25 }, (_, k) => ({ from: k % 4, to: Math.floor(k / 4) % 4 })),
      }),
      "arrows: must hold at most 24",
    ],
    [set(ring, { arrows: [1] }), "arrows[0]: must be an arrow {from, to}"],
    [arrow(ring, 0, { way: 1 }), "arrows[0].way: not a member of an arrow"],
    [arrow(ring, 0, { from: 4 }), "arrows[0].from: must be from 0 to 3"],
    [arrow(ring, 0, { to: -1 }), "arrows[0].to: must be from 0 to 3"],
    [
      arrow(ring, 1, { to: 1, from: 0 }),
      "arrows[1]: goes the way arrows[0] goes; draw each arrow once",
    ],
    [arrow(ring, 0, { label: card("x") }), "arrows: label every arrow, or none"],
    [
      arrow(machine, 0, { label: { empty: true } }),
      "arrows[0].label: a symbol is a card, an object id, a ball or a shape",
    ],
    [set(ring, { start: 4 }), "start: must be from 0 to 3"],
    [set(ring, { ends: [] }), "ends: must hold at least 1"],
    [set(ring, { ends: [3, 3] }), "ends[1]: names states[3] twice"],
    [set(ring, { ends: [9] }), "ends[0]: must be from 0 to 3"],
    [
      set(machine, { strip: [{ ask: true }, { ask: true }] }),
      "strip[1]: a strip hides one symbol at most",
    ],
    [set(machine, { strip: [] }), "strip: must hold at least 1"],
    [
      set(option, { strip: [card("A"), { ask: true }] }),
      'strip[1]: "?" stands only in a strip beneath a diagram',
    ],
    [
      set(option, { strip: Array.from({ length: 13 }, () => card("A")) }),
      "strip: must hold at most 12",
    ],
    [set(fruit, { rules: [] }), "rules: must hold at least 1"],
    [
      set(fruit, {
        rules: Array.from({ length: 7 }, (_, k) => ({ from: [card(String(k))], to: [] })),
      }),
      "rules: must hold at most 6",
    ],
    [set(fruit, { rules: [3] }), "rules[0]: must be a card {from, to}"],
    [rule(fruit, 0, { by: 1 }), "rules[0].by: not a member of a card"],
    [rule(fruit, 0, { from: [] }), "rules[0].from: must hold at least 1"],
    [
      rule(fruit, 0, { from: [card("A"), card("B"), card("C"), card("D")] }),
      "rules[0].from: must hold at most 3",
    ],
    [
      rule(fruit, 0, { to: Array.from({ length: 5 }, () => card("A")) }),
      "rules[0].to: must hold at most 4",
    ],
    [
      rule(fruit, 0, { to: [{ ask: true }] }),
      'rules[0].to[0]: "?" stands only in a strip beneath a diagram',
    ],
    [
      rule(fruit, 0, { to: ["fruit.apple"] }),
      "rules[0]: changes nothing; its two sides must differ",
    ],
    [set(fruit, { mode: "some" }), "mode: must be one of one, all"],
    [
      set(beads, { rules: [{ from: [bead("red"), bead("red")], to: [] }] }),
      'rules[0].from: in mode "all" a card starts from one symbol',
    ],
    [
      set(beads, {
        rules: [
          { from: [bead("red")], to: [] },
          { from: [bead("red")], to: [bead("blue")] },
        ],
      }),
      'rules[1].from: rules[0] starts from it too; in mode "all" one card each',
    ],
    [set(fruit, { word: undefined }), "word: cards of rules need the row they start from"],
    [set(fruit, { word: [] }), "word: must hold at least 1"],
    [
      {
        kind: "states",
        states: [card("A"), card("B"), card("C")],
        places: [
          [0, 0],
          [1, 0],
          [2, 0],
        ],
        arrows: [{ from: 0, to: 2 }],
      },
      "arrows[0]: runs over states[1]; set the states so that it runs clear of it",
    ],
    [
      {
        kind: "states",
        states: "ABCDEFGH".split("").map((c) => card(c)),
        arrows: [
          { from: 0, to: 2 },
          { from: 2, to: 0 },
        ],
      },
      "arrows[0]: runs over states[1] in the ring; give the states places, or draw fewer arrows",
    ],
  ];
  for (const [scene, problem] of cases) {
    const problems = refuse(JSON.parse(JSON.stringify(scene)));
    assert.equal(problems[0], problem, JSON.stringify(scene));
  }
  // Labels with no room, and a start arrow with none.
  const crowded = {
    kind: "states",
    states: "ABCDE".split("").map((c) => card(c)),
    places: [
      [4, 0],
      [1, 0],
      [2, 0],
      [3, 0],
      [0, 0],
    ],
    arrows: [
      [3, 3],
      [3, 1],
      [0, 2],
      [2, 2],
      [4, 1],
      [2, 4],
      [0, 4],
      [0, 1],
      [4, 4],
      [4, 0],
      [2, 3],
      [1, 3],
      [2, 0],
      [0, 0],
      [4, 3],
      [4, 2],
    ].map(([from, to]) => ({ from, to, label: card("x") })),
    start: 1,
  };
  const problems = refuse(crowded);
  assert.ok(
    problems.includes("start: the start arrow has no room beside its state; set the states apart"),
  );
  assert.ok(
    problems.some((p) =>
      /^arrows\[\d+\]\.label: has no room clear of the other arrows and labels; set the states apart$/.test(
        p,
      ),
    ),
  );
});

test("the words of states in Russian: a diagram, cards of rules and a strip", () => {
  const ru = new Tongue("ru");
  const diagram = {
    kind: "states",
    states: [{ card: "A", color: "blue" }, { card: "B" }, { ball: "red" }],
    places: [
      [0, 0],
      [1, 0],
      [2, 0],
    ],
    arrows: [
      { from: 0, to: 1, label: { ball: "green" } },
      { from: 1, to: 2, label: "animal.cat" },
      { from: 2, to: 2, label: { card: "x" } },
    ],
    start: 0,
    ends: [1, 2],
    strip: [{ ball: "green" }, { ask: true }],
  };
  assert.equal(
    states.describe(diagram, ru),
    "Схема: 3 кружка и 3 стрелки. Кружки: A на синем фоне, B и красная бусина. Стрелки: A на синем фоне → B (на стрелке зелёная бусина), B → красная бусина (на стрелке кошка) и красная бусина → красная бусина (на стрелке x). Стрелка «старт» указывает на кружок: A на синем фоне. Двойные кружки: B и красная бусина. Внизу написано: путь идёт по стрелкам и записывает картинку с каждой стрелки на пути. Путь начинается у стрелки «старт» и заканчивается в двойном кружке. Внизу ряд из 2: зелёная бусина, знак вопроса.",
  );
  assert.equal(
    states.describe(
      { kind: "states", states: ["fruit.apple", "fruit.pear"], arrows: [{ from: 0, to: 1 }] },
      ru,
    ),
    "Схема: 2 кружка и 1 стрелка. Кружки по кругу по часовой стрелке: яблоко и груша. Стрелка: яблоко → груша. Внизу написано: каждый шаг — по одной стрелке.",
  );
  assert.equal(
    render(
      {
        kind: "states",
        states: [{ card: "A" }, { card: "B" }, { card: "C" }],
        arrows: [
          { from: 0, to: 1 },
          { from: 1, to: 2 },
        ],
        ends: [2],
      },
      noto,
      { lang: "ru" },
    ).alt,
    "Схема: 3 кружка и 2 стрелки. Кружки по кругу по часовой стрелке: A, B и C. Стрелки: A → B и B → C. Двойной кружок: C. Внизу написано: путь идёт по стрелкам и записывает букву каждого кружка на пути. Путь заканчивается в двойном кружке.",
  );
  const rules = {
    kind: "states",
    rules: [
      { from: [{ card: "A" }, { card: "B" }], to: [] },
      { from: [{ card: "B" }], to: [{ card: "A" }] },
    ],
    word: [{ card: "A" }, { card: "B" }, { card: "B" }],
    strip: [{ card: "A" }],
  };
  assert.equal(
    states.describe(rules, ru),
    "2 карточки с правилами: A, B → ничего; B → A. Начальный ряд: A, B, B. Каждый шаг — одна карточка в одном месте ряда. Ряд-цель: A.",
  );
  assert.equal(
    states.describe(
      {
        kind: "states",
        rules: [{ from: ["fruit.apple"], to: ["fruit.apple", "fruit.pear"] }],
        mode: "all",
        word: ["fruit.apple"],
      },
      ru,
    ),
    "1 карточка с правилом: яблоко → яблоко, груша. Начальный ряд: яблоко. Каждый шаг меняет сразу все картинки ряда, каждую по своей карточке.",
  );
  assert.equal(
    states.describe(
      {
        kind: "states",
        strip: [{ shape: "square", color: "red" }, "fruit.apple", { ball: "yellow" }],
      },
      ru,
    ),
    "Ряд из 3: красный квадрат, яблоко, жёлтая бусина.",
  );
  // A strip alone draws no words of its own.
  assert.deepEqual(
    drawnWords(render({ kind: "states", strip: ["fruit.apple"] }, noto, { lang: "ru" }).svg),
    [],
  );
  // The fixed words a picture draws come in Russian, and the English stays as it was.
  const words = drawnWords(render(rules, noto, { lang: "ru" }).svg);
  for (const word of [
    "ничего",
    "Старт:",
    "Цель:",
    "Каждый шаг — одна карточка в одном месте ряда.",
  ])
    assert.ok(words.includes(word), word);
  assert.ok(drawnWords(render(diagram, noto, { lang: "ru" }).svg).includes("старт"));
  assert.ok(drawnWords(render(rules, noto).svg).includes("nothing"));
  assert.deepEqual(captionsOf(rules as unknown as StatesScene), [
    "Each step uses one card at one place of the row.",
  ]);
});

test("every example of states has its words in Russian, in the picture and in its text", () => {
  for (const [i, scene] of examples("states").entries()) {
    const ru = render(scene, noto, { lang: "ru" });
    // Cards of states show letters, which are symbols, not words.
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
  }
});

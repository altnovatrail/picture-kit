import assert from "node:assert/strict";
import { test } from "node:test";
import {
  apply,
  type CircuitScene,
  circuit,
  evaluate,
  hiddenWirings,
  netOf,
  settingsOf,
} from "../src/kinds/circuit.ts";
import { hopsOf, layout, type Node } from "../src/kinds/circuit-parts.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { check } from "../src/render.ts";
import { examples } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  circuit.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = circuit.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: switches, boxes, lamps, wires, dots, the cover, trials. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

const wired: Obj = {
  kind: "circuit",
  inputs: [
    { label: "A", on: true },
    { label: "B", on: false },
    { label: "C", type: "button" },
  ],
  gates: [
    { type: "both", from: ["A", "B"] },
    { type: "not", from: ["C"] },
    { type: "either", from: [0, 1] },
  ],
  lamps: [
    { label: "1", from: 2 },
    { label: "2", from: 0, lit: false },
  ],
};

const tried: Obj = {
  kind: "circuit",
  inputs: [{ label: "A" }, { label: "B" }],
  gates: [{ type: "ask", from: ["A", "B"] }],
  lamps: [{ label: "1", from: 0 }],
  trials: [
    { on: ["A"], lit: ["1"] },
    { on: ["A", "B"], lit: [] },
    { on: [], lit: [], ask: ["1"] },
  ],
};

const covered: Obj = {
  kind: "circuit",
  style: "hidden",
  wiring: "own",
  inputs: [
    { label: "A", type: "button" },
    { label: "B", type: "button" },
  ],
  lamps: [{ label: "1" }, { label: "2" }],
  trials: [{ on: ["A"], lit: ["2"] }],
  facts: { wires: ["B", "A"] },
};

function variant(base: Obj, change: (s: Obj) => void): Obj {
  const s = structuredClone(base);
  change(s);
  return s;
}

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("circuit") as Obj[];
  assert.ok(scenes.length >= 14);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("every switch, box, lamp, wire, branch and trial is drawn once", () => {
  const svg = paint(wired).svg;
  assert.equal(drawn(svg, "input"), 3);
  assert.equal(drawn(svg, "gate"), 3);
  assert.equal(drawn(svg, "lamp"), 2);
  // A wire for each port: two into BOTH, one into NOT, two into EITHER, one into each lamp.
  assert.equal(drawn(svg, "wire"), 7);
  // BOTH feeds EITHER and lamp 2: its wire branches once.
  assert.equal(drawn(svg, "dot"), 1);
  for (const word of ["BOTH", "NOT", "EITHER"]) assert.ok(svg.includes(`>${word}</text>`), word);
  for (const label of ["A", "B", "C", "1", "2"]) assert.ok(svg.includes(`>${label}</text>`));
  const table = paint(tried).svg;
  assert.equal(drawn(table, "trial"), 3);
  assert.ok(table.includes(">?</text>"));
  assert.equal(table.split(">on</text>").length - 1, 3);
  assert.equal(table.split(">off</text>").length - 1, 3);
  const hidden = paint(covered).svg;
  assert.equal(drawn(hidden, "cover"), 1);
  assert.equal(drawn(hidden, "gate"), 0);
  assert.equal(drawn(hidden, "wire"), 4);
  assert.ok(hidden.includes(">buttons</text>"));
});

test("a wire jumps over another where they cross, and never over its own", () => {
  const level = {
    net: 0,
    points: [
      { x: 0, y: 50 },
      { x: 100, y: 50 },
    ],
  };
  const upright = {
    net: 1,
    points: [
      { x: 40, y: 0 },
      { x: 40, y: 90 },
    ],
  };
  assert.deepEqual(hopsOf([level, upright]), [{ net: 0, x: 40, y: 50 }]);
  assert.deepEqual(hopsOf([level, { ...upright, net: 0 }]), []);
  // An upright piece that ends on the level one, or stands at its very end, is no crossing.
  assert.deepEqual(
    hopsOf([
      level,
      {
        net: 1,
        points: [
          { x: 40, y: 0 },
          { x: 40, y: 50 },
        ],
      },
    ]),
    [],
  );
  assert.deepEqual(
    hopsOf([
      level,
      {
        net: 1,
        points: [
          { x: 98, y: 0 },
          { x: 98, y: 90 },
        ],
      },
    ]),
    [],
  );
  // In the gallery, the wire from EITHER to lamp 1 jumps over the one from TOGGLE to BOTH.
  const svg = paint(examples("circuit")[10] as Obj).svg;
  assert.equal(svg.split("A6 6 0 0 1").length - 1, 1);
});

test("the states drawn: a knob up or down, a cap pressed, a lamp lit, off or asked", () => {
  const on = paint({
    kind: "circuit",
    inputs: [
      { label: "A", on: true },
      { label: "B", on: false },
      { label: "C" },
      { label: "D", type: "button", on: true },
      { label: "E", type: "button" },
    ],
    gates: [
      { type: "both", from: ["A", "B"] },
      { type: "toggle", from: ["C", "D"] },
      { type: "either", from: [0, 1] },
      { type: "either", from: [2, "E"] },
    ],
    lamps: [{ label: "1", from: 3 }],
  }).svg;
  // Yellow marks what is on: the knob of A and the cap of D.
  assert.equal(on.split('fill="#f7c531"').length - 1, 2);
  // C and E show no state: a "?" each, and one in the lamp.
  assert.equal(on.split(">?</text>").length - 1, 3);
  const lit = paint({
    kind: "circuit",
    inputs: [{ label: "A", on: true }],
    lamps: [{ label: "1", from: "A", lit: true }],
  }).svg;
  // A lit lamp is yellow with rays round it.
  assert.equal(lit.split('fill="#f7c531"').length - 1, 2);
  assert.equal(lit.split("<line").length - 1, 7);
});

test("the words say every switch, box, lamp and trial, never the lamps' states asked", () => {
  assert.equal(
    circuit.describe(wired),
    "A circuit: the current runs along wires from the switches and buttons on the left, through boxes, to the lamps on the right. Switch A is on, switch B is off and button C shows no state. A BOTH box is on when both wires into it are on; an EITHER box is on when one or both of its wires are on; a NOT box is on when its one wire is off. Box 1, BOTH, takes the wires from switch A and switch B. Box 2, NOT, takes the wire from button C. Box 3, EITHER, takes the wires from box 1 and box 2. Lamp 1 takes the wire from box 3 and shows a question mark; lamp 2 takes the wire from box 1 and is off.",
  );
  assert.equal(
    circuit.describe(tried),
    "A circuit: the current runs along wires from the switches on the left, through boxes, to the lamps on the right. Switches A and B, their states in the table. A box with a question mark is a BOTH, an EITHER or a TOGGLE box, its word not shown. Box 1, with a question mark, takes the wires from switch A and switch B. Lamp 1 takes the wire from box 1. A table below shows 3 trials, one row each. Trial 1: A on, B off; lamp 1 lit. Trial 2: A on, B on; lamp 1 off. Trial 3: A off, B off; lamp 1 a question mark.",
  );
  assert.equal(
    circuit.describe(covered),
    "Buttons A and B on the left are joined to lamps 1 and 2 on the right by wires under a cover, which hides them. Each lamp is wired to one of the buttons and is lit exactly when that button is pressed; no two lamps share a button. A table below shows one trial, one row each. Trial 1: A pressed, B not pressed; lamp 1 off, lamp 2 lit.",
  );
  assert.match(
    circuit.describe({ ...covered, wiring: "one", facts: undefined }),
    /; two lamps may share a button\./,
  );
  assert.match(
    circuit.describe({
      kind: "circuit",
      inputs: [{ label: "A" }],
      lamps: [{ label: "1", from: "A", lit: true }],
    }),
    /to the lamps on the right\. Switch A shows no state\. Lamp 1 takes the wire from switch A and is lit\.$/,
  );
  assert.match(
    circuit.describe({
      kind: "circuit",
      inputs: [
        { label: "A", on: true },
        { label: "B", on: true },
      ],
      gates: [{ type: "toggle", from: ["A", "B"] }],
      lamps: [{ label: "1", from: 0 }],
    }),
    /\. A TOGGLE box is on when exactly one of its two wires is on\. Box 1, TOGGLE, takes/,
  );
});

test("a box works out its output, and the circuit its lamps", () => {
  assert.equal(apply("both", [true, false]), false);
  assert.equal(apply("both", [true, true]), true);
  assert.equal(apply("either", [false, true]), true);
  assert.equal(apply("either", [false, false]), false);
  assert.equal(apply("not", [false]), true);
  assert.equal(apply("toggle", [true, true]), false);
  assert.equal(apply("toggle", [false, true]), true);
  const s = wired as unknown as CircuitScene;
  const net = netOf(s);
  assert.deepEqual(net.col, [0, 0, 0, 1, 1, 2]);
  assert.deepEqual(evaluate(s, net, [true, false, false]).lamps, [true, false]);
  assert.deepEqual(evaluate(s, net, [true, true, true]).lamps, [true, true]);
  assert.deepEqual(evaluate(s, net, [false, false, true]).lamps, [false, false]);
  assert.deepEqual(settingsOf([true, undefined, undefined]), [
    [true, false, false],
    [true, false, true],
    [true, true, false],
    [true, true, true],
  ]);
  // The one trial lights lamp 2 alone with A pressed: lamp 2 is A's, lamp 1 is B's.
  assert.deepEqual(hiddenWirings(covered as unknown as CircuitScene), [[1, 0]]);
});

/** A small random number source, the same every run. */
function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

/** A random circuit of up to 6 switches, 8 boxes and 4 lamps, each box fed by what stands before it. */
function randomCircuit(next: () => number): CircuitScene {
  const inputs = Array.from({ length: 2 + Math.floor(next() * 5) }, (_, i) => ({
    label: "ABCDEF"[i]!,
    on: next() < 0.5,
  }));
  const gates: { type: "both" | "either" | "not" | "toggle"; from: (string | number)[] }[] = [];
  /** pick is a switch or a box drawn so far, other than but. */
  const pick = (but?: string | number): string | number => {
    const all = [...inputs.map((v): string | number => v.label), ...gates.map((_, k) => k)];
    const left = all.filter((r) => r !== but);
    return left[Math.floor(next() * left.length)]!;
  };
  const count = Math.floor(next() * 7);
  for (let k = 0; k < count; k++) {
    const type = (["both", "either", "not", "toggle"] as const)[Math.floor(next() * 4)]!;
    const a = pick();
    const b = pick(a);
    gates.push({ type, from: type === "not" ? [a] : [a, b] });
  }
  const unused = gates.map((_, k) => k).filter((k) => !gates.some((g) => g.from.includes(k)));
  const lamps = unused
    .slice(0, 4)
    .map((k, i) => ({ label: String(i + 1), from: k as string | number }));
  if (lamps.length === 0) lamps.push({ label: "1", from: pick() });
  return { kind: "circuit", inputs, gates, lamps } as CircuitScene;
}

type Box = { x0: number; x1: number; y0: number; y1: number };

/** enters tells whether a straight piece of wire passes inside a box, not just touching its edge. */
function enters(a: { x: number; y: number }, b: { x: number; y: number }, box: Box): boolean {
  const lo = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y) };
  const hi = { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y) };
  return lo.x < box.x1 && hi.x > box.x0 && lo.y < box.y1 && hi.y > box.y0;
}

test("no wire passes through a box, and no two wires run along each other, on random circuits", () => {
  const next = random(38);
  let laid = 0;
  for (let round = 0; round < 400; round++) {
    const scene = randomCircuit(next);
    const s = scene as unknown as Obj;
    if (check(s).length > 0) continue;
    laid++;
    const net = netOf(scene);
    const gates = scene.gates ?? [];
    const nodes: Node[] = [
      ...scene.inputs.map(() => ({ col: 0, w: 32, h: 48, from: [] })),
      ...gates.map((_, k) => ({ col: net.col[net.inputs + k]!, w: 80, h: 48, from: net.from[k]! })),
      ...scene.lamps.map((_, i) => ({
        col: net.depth + 1,
        w: 44,
        h: 44,
        from: [net.lampFrom[i]!],
      })),
    ];
    const widths = [32, ...Array.from({ length: net.depth }, () => 80), 44];
    const l = layout(nodes, widths, 40, 64);
    const boxes = nodes.map((v, i) => ({
      x0: l.cols[v.col]!,
      x1: l.cols[v.col]! + widths[v.col]!,
      y0: l.y[i]! - v.h / 2,
      y1: l.y[i]! + v.h / 2,
    }));
    const pieces = l.ways.flatMap((w) =>
      w.points.slice(1).map((p, k) => ({ net: w.net, a: w.points[k]!, b: p })),
    );
    const about = JSON.stringify(scene);
    for (const { a, b } of pieces)
      for (const [i, box] of boxes.entries()) assert.ok(!enters(a, b, box), `node ${i}: ${about}`);
    for (const p of pieces)
      for (const q of pieces) {
        if (p.net >= q.net) continue;
        const flat = (r: typeof p) => r.a.y === r.b.y;
        const along =
          flat(p) && flat(q)
            ? p.a.y === q.a.y &&
              Math.min(Math.max(p.a.x, p.b.x), Math.max(q.a.x, q.b.x)) >
                Math.max(Math.min(p.a.x, p.b.x), Math.min(q.a.x, q.b.x))
            : !flat(p) &&
              !flat(q) &&
              p.a.x === q.a.x &&
              Math.min(Math.max(p.a.y, p.b.y), Math.max(q.a.y, q.b.y)) >
                Math.max(Math.min(p.a.y, p.b.y), Math.min(q.a.y, q.b.y));
        assert.ok(!along, `nets ${p.net} and ${q.net} run along each other: ${about}`);
      }
  }
  assert.ok(laid > 150, `${laid} circuits laid out`);
});

test("every limit refuses with its path", () => {
  const two = { kind: "circuit", inputs: [{ label: "A" }, { label: "B" }] };
  const cases: [Obj, string][] = [
    [{ ...wired, colour: "red" }, "scene.colour: not a member of this kind"],
    [{ ...wired, style: "pipes" }, "style: must be one of wires, hidden"],
    [{ ...wired, inputs: [] }, "inputs: must hold at least 1"],
    [
      { ...wired, inputs: Array.from({ length: 7 }, (_, i) => ({ label: "ABCDEFG"[i] })) },
      "inputs: must hold at most 6",
    ],
    [
      { ...two, inputs: ["A"], lamps: [] },
      'inputs[0]: must be a switch, as {"label": "A", "on": true}',
    ],
    [
      variant(wired, (s) => ((s.inputs as Obj[])[0]!.colour = "red")),
      "inputs[0].colour: not a member of a switch",
    ],
    [
      variant(wired, (s) => ((s.inputs as Obj[])[0]!.type = "lever")),
      "inputs[0].type: must be one of switch, button",
    ],
    [
      variant(wired, (s) => ((s.inputs as Obj[])[0]!.on = "yes")),
      "inputs[0].on: must be true or false",
    ],
    [
      variant(wired, (s) => ((s.inputs as Obj[])[1]!.label = "A")),
      'inputs[1].label: "A" names a switch or a lamp already',
    ],
    [
      variant(wired, (s) => ((s.inputs as Obj[])[0]!.label = "LEFT")),
      "inputs[0].label: at most 3 characters",
    ],
    [
      variant(tried, (s) => ((s.inputs as Obj[])[0]!.on = true)),
      "inputs[0].on: the trials give the switches' states; leave it out",
    ],
    [{ ...wired, gates: [] }, "gates: must hold at least 1"],
    [
      { ...wired, gates: ["both"] },
      'gates[0]: must be a box, as {"type": "both", "from": ["A", "B"]}',
    ],
    [
      variant(wired, (s) => ((s.gates as Obj[])[0]!.type = "and")),
      "gates[0].type: must be one of both, either, not, toggle, ask",
    ],
    [
      variant(wired, (s) => ((s.gates as Obj[])[1]!.from = ["A", "B"])),
      "gates[1].from: must hold at most 1",
    ],
    [
      variant(wired, (s) => ((s.gates as Obj[])[0]!.from = ["A"])),
      "gates[0].from: must hold at least 2",
    ],
    [
      variant(wired, (s) => ((s.gates as Obj[])[0]!.from = ["A", "Z"])),
      "gates[0].from[1]: no switch is labelled Z",
    ],
    [
      variant(wired, (s) => ((s.gates as Obj[])[0]!.from = ["A", 7])),
      "gates[0].from[1]: must be a switch's label, or the index of a box from 0 to 2",
    ],
    [
      variant(wired, (s) => ((s.gates as Obj[])[0]!.from = ["A", 0])),
      "gates[0].from[1]: a box cannot feed itself",
    ],
    [
      variant(wired, (s) => ((s.gates as Obj[])[0]!.from = ["A", "A"])),
      "gates[0].from[1]: the same wire twice; a box takes two different wires",
    ],
    [
      variant(wired, (s) => ((s.gates as Obj[])[0]!.from = ["A", 2])),
      "gates[0].from: the wires go round in a loop back to this box",
    ],
    [
      variant(wired, (s) => {
        (s.gates as Obj[])[2]!.from = [1, "B"];
        (s.lamps as Obj[])[1]!.from = "A";
      }),
      "gates[0]: its output leads nowhere; wire it to a box or a lamp",
    ],
    [
      {
        kind: "circuit",
        inputs: [{ label: "A", on: true }],
        gates: [
          { type: "not", from: ["A"] },
          { type: "not", from: [0] },
          { type: "not", from: [1] },
          { type: "not", from: [2] },
        ],
        lamps: [{ label: "1", from: 3 }],
      },
      "gates[3]: more than 3 boxes in a row from a switch; at most 3",
    ],
    [{ ...wired, lamps: [] }, "lamps: must hold at least 1"],
    [
      { ...two, lamps: Array.from({ length: 5 }, (_, i) => ({ label: String(i), from: "A" })) },
      "lamps: must hold at most 4",
    ],
    [{ ...two, lamps: [1] }, 'lamps[0]: must be a lamp, as {"label": "1", "from": 0}'],
    [
      { ...two, lamps: [{ label: "1", from: "A", glow: 1 }] },
      "lamps[0].glow: not a member of a lamp",
    ],
    [
      { ...two, lamps: [{ label: "1" }] },
      "lamps[0].from: must be the switch or the box the lamp is wired to",
    ],
    [{ ...two, lamps: [{ label: "1", from: "A", lit: 1 }] }, "lamps[0].lit: must be true or false"],
    [
      { ...two, lamps: [{ label: "A", from: "A" }] },
      'lamps[0].label: "A" names a switch or a lamp already',
    ],
    [
      variant(tried, (s) => ((s.lamps as Obj[])[0]!.lit = true)),
      "lamps[0].lit: the trials give the lamps' states; leave it out",
    ],
    [
      variant(wired, (s) => ((s.lamps as Obj[])[1]!.lit = true)),
      "lamps[1].lit: with the switches as drawn the lamp is off",
    ],
    [
      {
        kind: "circuit",
        inputs: [{ label: "A" }, { label: "B" }],
        gates: [{ type: "both", from: ["A", "B"] }],
        lamps: [
          { label: "1", from: 0, lit: true },
          { label: "2", from: "A", lit: false },
        ],
      },
      "lamps: no setting of the switches whose state is not shown lights the lamps as drawn",
    ],
    [{ ...tried, trials: [] }, "trials: must hold at least 1"],
    [{ ...tried, trials: ["A"] }, 'trials[0]: must be a trial, as {"on": ["A"], "lit": ["1"]}'],
    [
      { ...tried, trials: [{ on: [], lit: [], note: "x" }] },
      "trials[0].note: not a member of a trial",
    ],
    [
      { ...tried, trials: [{ on: ["Z"], lit: [] }] },
      "trials[0].on[0]: must be the label of a switch",
    ],
    [
      { ...tried, trials: [{ on: [], lit: ["A"] }] },
      "trials[0].lit[0]: must be the label of a lamp",
    ],
    [
      { ...tried, trials: [{ on: ["A"], lit: [], ask: ["A"] }] },
      "trials[0].ask[0]: A is named twice",
    ],
    [
      { ...tried, trials: [{ on: [], lit: [], ask: ["Q"] }] },
      "trials[0].ask[0]: must be the label of a switch or a lamp",
    ],
    [
      {
        ...tried,
        gates: [{ type: "both", from: ["A", "B"] }],
        trials: [{ on: ["A"], lit: ["1"] }],
      },
      "trials[0].lit: with A on, lamp 1 is off",
    ],
    [
      {
        ...tried,
        gates: [{ type: "either", from: ["A", "B"] }],
        trials: [{ on: [], lit: ["1"] }],
      },
      "trials[0].lit: with every switch off, lamp 1 is off",
    ],
    [
      {
        ...tried,
        gates: [{ type: "both", from: ["A", "B"] }],
        trials: [{ on: ["A", "B"], lit: [] }],
      },
      "trials[0].lit: with A and B on, lamp 1 is lit",
    ],
    [
      { ...tried, trials: [{ on: [], lit: ["1"] }] },
      'gates: no kind of box in place of "?" lights the lamps and the trials as drawn',
    ],
    [
      { ...tried, trials: undefined },
      'gates: a box "?" needs lamps drawn lit or off, or trials, to tell what it is',
    ],
    [{ ...wired, wiring: "own" }, 'wiring: only the style "hidden" has a rule of hidden wires'],
    [{ ...wired, facts: { wires: [] } }, 'facts: only the style "hidden" hides its wires'],
    [{ ...covered, gates: [] }, "gates: the wires are hidden; a hidden circuit shows no boxes"],
    [{ ...covered, wiring: "each" }, "wiring: must be one of one, own"],
    [
      { ...covered, wiring: undefined },
      "wiring: must be one of one, own: how the hidden wires run",
    ],
    [{ ...covered, trials: undefined }, "trials: the hidden wires need trials to tell them"],
    [
      variant(covered, (s) => ((s.lamps as Obj[])[0]!.from = "A")),
      "lamps[0].from: the wires are hidden; the trials tell them",
    ],
    [
      {
        ...covered,
        lamps: [{ label: "1" }, { label: "2" }, { label: "3" }],
        facts: undefined,
      },
      "wiring: more lamps than switches cannot each have a switch of their own",
    ],
    [
      { ...covered, trials: [{ on: [], lit: ["1"] }], facts: undefined },
      "trials: no wiring of the lamps to the switches fits them",
    ],
    [{ ...covered, facts: "B" }, "facts: must hold wires, the switch of each lamp in order"],
    [
      { ...covered, facts: { wires: ["B", "A"], more: 1 } },
      "facts.more: not a member of the facts",
    ],
    [{ ...covered, facts: { wires: ["B"] } }, "facts.wires: must hold at least 2"],
    [{ ...covered, facts: { wires: ["B", "Z"] } }, "facts.wires[1]: must be the label of a switch"],
    [
      { ...covered, facts: { wires: ["A", "B"] } },
      "facts.wires: the rule and the trials do not allow this wiring",
    ],
  ];
  for (const [scene, problem] of cases)
    assert.ok(refuse(scene).includes(problem), `${problem}\n${refuse(scene).join("\n")}`);
  // A circuit wider than the picture: six switches and labels as long as they may be, with three
  // columns of boxes and many wires between them.
  const wide = {
    kind: "circuit",
    inputs: Array.from({ length: 6 }, (_, i) => ({ label: `S${i}`, on: true })),
    gates: [
      { type: "both", from: ["S0", "S5"] },
      { type: "both", from: ["S1", "S4"] },
      { type: "both", from: ["S2", "S3"] },
      { type: "toggle", from: [0, "S3"] },
      { type: "toggle", from: [1, "S0"] },
      { type: "either", from: [3, "S5"] },
      { type: "either", from: [4, 2] },
      { type: "either", from: [3, "S1"] },
    ],
    lamps: [
      { label: "L1", from: 5 },
      { label: "L2", from: 6 },
      { label: "L3", from: 7 },
      { label: "L4", from: "S2" },
    ],
  };
  assert.match(
    refuse(wide).join("\n"),
    /^scene: the circuit would be \d+ px wide, more than 640;/m,
  );
});

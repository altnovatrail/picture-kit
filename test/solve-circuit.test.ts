import assert from "node:assert/strict";
import { test } from "node:test";
import type { CircuitScene } from "../src/kinds/circuit.ts";
import { check, SceneError } from "../src/render.ts";
import { type CircuitQuestion, circuitSolver, setOf } from "../src/solve/circuit.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { type Option, unread, type Value } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("circuit") as CircuitScene[];
const answer = (scene: unknown, question: unknown, options?: Option[]) => {
  const proof = prove("circuit", scene, question, undefined, options ? { options } : undefined);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, givens?: unknown, options?: Option[]) => {
  try {
    prove("circuit", scene, question, givens, options ? { options } : undefined);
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
const asked: [number, CircuitQuestion, Value][] = [
  [0, { ask: "count-lit" }, { number: 1 }],
  [1, { ask: "lit", lamp: "L" }, { truth: true }],
  [2, { ask: "which-on" }, { text: "A" }],
  [3, { ask: "trial-lamp", trial: 3, lamp: "1" }, { truth: true }],
  [4, { ask: "drives", lamp: "2" }, { text: "C" }],
  [5, { ask: "flip", lamp: "1" }, { text: "A" }],
  [6, { ask: "count-settings", lamp: "1" }, { number: 5 }],
  [7, { ask: "count-settings", lamp: "1" }, { number: 8 }],
  [8, { ask: "box", box: 1 }, { text: "TOGGLE" }],
  [9, { ask: "drives", lamp: "3" }, { text: "A" }],
  [10, { ask: "which-on" }, { text: "B" }],
  [11, { ask: "fewest-on", lamp: "1" }, { number: 1 }],
  [12, { ask: "trial-on", trial: 3 }, { text: "A and C" }],
  [13, { ask: "count-settings", lamp: "1" }, { number: 4 }],
  [14, { ask: "trial-lamp", trial: 4, lamp: "1" }, { truth: true }],
  [15, { ask: "count-lit" }, { number: 1 }],
  [16, { ask: "box", box: 1 }, { text: "TOGGLE" }],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value] of asked) {
    const proof = prove("circuit", gallery[i], question);
    assert.deepEqual(proof.proved && proof.answer, value, `scene ${i}`);
    assert.deepEqual(unread(circuitSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks: [number, CircuitQuestion | undefined, Option[], number][] = [
    [0, undefined, numbers(0, 1, 2, 3, 4), 1],
    [2, undefined, [...texts("A", "B", "A and B", "none"), told], 0],
    [4, undefined, [...texts("A", "B", "C", "none"), told], 2],
    [6, undefined, numbers(3, 4, 5, 6, 8), 2],
    [6, { ask: "which-lights", lamp: "1" }, [...texts("B", "C", "B and C", "none"), told], 2],
    [8, undefined, [...texts("BOTH", "EITHER", "TOGGLE", "NOT"), told], 2],
    [11, undefined, numbers(0, 1, 2, 3, 4), 1],
    [12, undefined, [...texts("A", "A and B", "A and C", "A, B and C"), told], 2],
    [16, { ask: "box", box: 2 }, [...texts("BOTH", "EITHER", "TOGGLE", "NOT"), told], 4],
  ];
  for (const [i, question, options, key] of tasks) {
    const task = {
      solver: "circuit",
      scene: gallery[i],
      question: question ?? asked[i]![1],
      options,
      key,
    };
    for (const t of turns(task))
      assert.deepEqual(checkTask(t), [], `scene ${i}: ${JSON.stringify(t.options)}`);
  }
});

// --- the answers against a count of every setting ---------------------------------------------------

/** A small random number source, the same every run. */
function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

type Scene = {
  kind: "circuit";
  inputs: { label: string; on?: boolean }[];
  gates: { type: "both" | "either" | "not" | "toggle"; from: (string | number)[] }[];
  lamps: { label: string; from: string | number }[];
};

/** A random circuit whose switches show their states, or none. */
function randomCircuit(next: () => number, states: boolean): Scene {
  const inputs = Array.from({ length: 1 + Math.floor(next() * 5) }, (_, i) => ({
    label: "ABCDE"[i]!,
    ...(states ? { on: next() < 0.5 } : {}),
  }));
  const gates: Scene["gates"] = [];
  /** pick is a switch or a box drawn so far, other than but. */
  const pick = (but?: string | number): string | number => {
    const all = [...inputs.map((v): string | number => v.label), ...gates.map((_, k) => k)];
    const left = all.filter((r) => r !== but);
    return left[Math.floor(next() * left.length)]!;
  };
  const count = Math.floor(next() * 5);
  for (let k = 0; k < count; k++) {
    const type = (["both", "either", "not", "toggle"] as const)[Math.floor(next() * 4)]!;
    if (type !== "not" && inputs.length + gates.length < 2) continue;
    const a = pick();
    const b = pick(a);
    gates.push({ type, from: type === "not" ? [a] : [a, b] });
  }
  const unused = gates.map((_, k) => k).filter((k) => !gates.some((g) => g.from.includes(k)));
  const lamps = unused
    .slice(0, 3)
    .map((k, i) => ({ label: String(i + 1), from: k as string | number }));
  if (lamps.length === 0) lamps.push({ label: "1", from: pick() });
  return { kind: "circuit", inputs, gates, lamps };
}

/** value works a wire out afresh, box by box, from the switches. */
function value(s: Scene, ref: string | number, on: readonly boolean[]): boolean {
  if (typeof ref === "string") return on[s.inputs.findIndex((v) => v.label === ref)]!;
  const g = s.gates[ref]!;
  const ins = g.from.map((r) => value(s, r, on));
  if (g.type === "both") return ins[0]! && ins[1]!;
  if (g.type === "either") return ins[0]! || ins[1]!;
  if (g.type === "not") return !ins[0];
  return ins[0] !== ins[1];
}

/** Every setting of n switches, as lists of states. */
function every(n: number): boolean[][] {
  return Array.from({ length: 2 ** n }, (_, m) =>
    Array.from({ length: n }, (_, i) => ((m >> i) & 1) === 1),
  );
}

test("the answers agree with working every setting out afresh, on random circuits", () => {
  const next = random(41);
  let tried = 0;
  for (let round = 0; round < 300; round++) {
    const s = randomCircuit(next, round % 2 === 0);
    if (check(s).length > 0) continue;
    tried++;
    const about = JSON.stringify(s);
    const solve = (question: CircuitQuestion) =>
      circuitSolver.solve(s as unknown as CircuitScene, question, {});
    const lamp = s.lamps[0]!;
    if (round % 2 === 0) {
      const on = s.inputs.map((v) => v.on!);
      const lit = s.lamps.filter((l) => value(s, l.from, on)).length;
      assert.deepEqual(
        solve({ ask: "count-lit" }),
        { proved: true, answer: { number: lit }, reads: solve({ ask: "count-lit" }).reads },
        about,
      );
      const flips = s.inputs.filter((_, j) => {
        const flipped = on.map((o, k) => (k === j ? !o : o));
        return value(s, lamp.from, flipped) !== value(s, lamp.from, on);
      });
      const proof = solve({ ask: "count-flips", lamp: "1" });
      assert.deepEqual(proof.proved && proof.answer, { number: flips.length }, about);
      const flip = solve({ ask: "flip", lamp: "1" });
      if (flips.length === 1)
        assert.deepEqual(flip.proved && flip.answer, { text: flips[0]!.label }, about);
      else assert.equal(flip.proved, false, about);
    } else {
      const all = every(s.inputs.length);
      const lighting = all.filter((on) => value(s, lamp.from, on));
      const proof = solve({ ask: "count-settings", lamp: "1" });
      assert.deepEqual(proof.proved && proof.answer, { number: lighting.length }, about);
      const off = solve({ ask: "count-settings", lamp: "1", lit: false });
      assert.deepEqual(off.proved && off.answer, { number: all.length - lighting.length }, about);
      const fewest = solve({ ask: "fewest-on", lamp: "1" });
      if (lighting.length === 0) assert.equal(fewest.proved, false, about);
      else
        assert.deepEqual(
          fewest.proved && fewest.answer,
          { number: Math.min(...lighting.map((on) => on.filter((o) => o).length)) },
          about,
        );
      const which = solve({ ask: "which-on", lamp: "1" });
      assert.equal(which.proved, lighting.length === 1, about);
    }
  }
  assert.ok(tried > 150, `${tried} circuits tried`);
});

// --- questions and their edges ---------------------------------------------------------------------

const unknown = (more: object = {}) => ({
  kind: "circuit",
  inputs: [{ label: "A" }, { label: "B" }, { label: "C" }],
  gates: [
    { type: "both", from: ["A", "B"] },
    { type: "either", from: [0, "C"] },
  ],
  lamps: [{ label: "1", from: 1 }],
  ...more,
});

const hidden = {
  kind: "circuit",
  style: "hidden",
  wiring: "one",
  inputs: [{ label: "A" }, { label: "B" }, { label: "C" }],
  lamps: [{ label: "1" }, { label: "2" }],
  trials: [
    { on: ["A", "B"], lit: ["1"] },
    { on: ["C"], lit: ["2"], ask: ["B"] },
  ],
};

test("settings, options and flips: one answer, several, or none", () => {
  // A and B, or C, light the lamp: three switches set in five ways do.
  const scene = unknown();
  assert.deepEqual(answer(scene, { ask: "count-settings", lamp: "1" }), { number: 5 });
  assert.deepEqual(answer(scene, { ask: "fewest-on", lamp: 0 }), { number: 1 });
  const which = answer(scene, { ask: "which-on", lamp: "1" });
  assert.ok("candidates" in which && which.candidates.length === 5);
  // Among the options, only "A and B" lights it, and "C" too would: then it cannot be told.
  const options = texts("A", "B", "A and B", "none");
  assert.deepEqual(answer(scene, { ask: "which-lights", lamp: "1" }, options), {
    text: "A and B",
  });
  assert.deepEqual(
    answer(scene, { ask: "which-lights", lamp: "1", lit: false }, texts("A and B", "C", "B")),
    {
      text: "B",
    },
  );
  const two = answer(scene, { ask: "which-lights", lamp: "1" }, [...texts("C", "A and B"), told]);
  assert.ok("candidates" in two && two.candidates.length === 2);
  // A lamp drawn lit keeps the settings to those that light it.
  const drawn = unknown({
    gates: [
      { type: "both", from: ["A", "B"] },
      { type: "either", from: [0, "C"] },
      { type: "not", from: ["C"] },
    ],
    lamps: [
      { label: "1", from: 1, lit: true },
      { label: "2", from: 2, lit: true },
    ],
  });
  assert.deepEqual(answer(drawn, { ask: "count-settings" }), { number: 1 });
  assert.deepEqual(answer(drawn, { ask: "which-on" }), { text: "A and B" });
  // No setting lights a lamp behind BOTH of a switch and its NOT.
  const never = {
    kind: "circuit",
    inputs: [{ label: "A" }],
    gates: [
      { type: "not", from: ["A"] },
      { type: "both", from: ["A", 0] },
    ],
    lamps: [{ label: "1", from: 1 }],
  };
  assert.deepEqual(answer(never, { ask: "count-settings", lamp: "1" }), { number: 0 });
  const none = prove("circuit", never, { ask: "fewest-on", lamp: "1" });
  assert.equal("why" in none && none.why, "no setting lights the lamp");
  const nothing = prove("circuit", never, { ask: "which-on", lamp: "1" });
  assert.equal("why" in nothing && nothing.why, "no setting fits");
  // A switch on its own, and flips that change nothing.
  const flat = {
    kind: "circuit",
    inputs: [
      { label: "A", on: true },
      { label: "B", on: true },
    ],
    gates: [{ type: "either", from: ["A", "B"] }],
    lamps: [{ label: "1", from: 0 }],
  };
  assert.deepEqual(answer(flat, { ask: "count-flips", lamp: "1" }), { number: 0 });
  const stuck = prove("circuit", flat, { ask: "flip", lamp: "1" });
  assert.equal("why" in stuck && stuck.why, "no switch flipped alone changes the lamp");
  assert.deepEqual(answer(flat, { ask: "lit", lamp: 0 }), { truth: true });
  assert.deepEqual(setOf(scene as unknown as CircuitScene, "C and A"), [0, 2]);
  assert.equal(setOf(scene as unknown as CircuitScene, "A and A"), undefined);
  assert.equal(setOf(scene as unknown as CircuitScene, "D"), undefined);
});

test("the trials tell the hidden wires, the boxes and the question marks", () => {
  // Lamp 1 lit in the first trial only: A or B. Lamp 2 with C alone: C.
  assert.deepEqual(answer(hidden, { ask: "count-wirings" }), { number: 2 });
  assert.deepEqual(answer(hidden, { ask: "drives", lamp: "2" }), { text: "C" });
  const one = answer(hidden, { ask: "drives", lamp: "1" });
  assert.deepEqual("candidates" in one && one.candidates, texts("A", "B"));
  // Lamp 1 is B's, by trial 1; it is off in trial 2, so B was off there.
  const offInTwo = {
    ...hidden,
    trials: [
      { on: ["B"], lit: ["1"] },
      { on: ["C"], lit: ["2"], ask: ["B"] },
    ],
  };
  assert.deepEqual(answer(offInTwo, { ask: "trial-on", trial: 2 }), { text: "C" });
  const lamp = {
    ...hidden,
    trials: [
      { on: ["A"], lit: ["1"] },
      { on: ["B"], lit: [], ask: ["2"] },
    ],
  };
  const unsure = answer(lamp, { ask: "trial-lamp", trial: 2, lamp: "2" });
  assert.deepEqual("candidates" in unsure && unsure.candidates, [
    { truth: true },
    { truth: false },
  ]);
  // A box "?" that no trial tells apart from another.
  const wide = {
    kind: "circuit",
    inputs: [{ label: "A" }, { label: "B" }],
    gates: [{ type: "ask", from: ["A", "B"] }],
    lamps: [{ label: "1", from: 0 }],
    trials: [{ on: ["A"], lit: ["1"] }],
  };
  const box = answer(wide, { ask: "box", box: 1 });
  assert.deepEqual("candidates" in box && box.candidates, texts("EITHER", "TOGGLE"));
  assert.deepEqual(prove("circuit", wide, { ask: "box", box: 1 }).reads, [
    "inputs[0]",
    "inputs[1]",
    "gates[0]",
    "lamps[0]",
    "trials[0]",
  ]);
});

test("a question that the scene does not fit is refused, saying why", () => {
  const known = {
    kind: "circuit",
    inputs: [{ label: "A", on: true }, { label: "B" }],
    gates: [{ type: "both", from: ["A", "B"] }],
    lamps: [
      { label: "1", from: 0 },
      { label: "2", from: "A", lit: true },
    ],
  };
  const tried = {
    kind: "circuit",
    inputs: [{ label: "A" }, { label: "B" }],
    gates: [{ type: "either", from: ["A", "B"] }],
    lamps: [{ label: "1", from: 0 }],
    trials: [
      { on: ["A"], lit: ["1"] },
      { on: ["B"], lit: [], ask: ["1"] },
    ],
  };
  const cases: [unknown, unknown, string[], unknown?, Option[]?][] = [
    [known, "lamp", ['question: must be an object with ask, as {"ask": "lit"}']],
    [
      known,
      { ask: "lit", lamp: "2" },
      ["givens.n: not a member of the givens of this solver, which takes none"],
      { n: 1 },
    ],
    [known, { ask: "lit", lamp: "9" }, ["question.lamp: none of lamps is labelled 9"]],
    [known, { ask: "lit" }, ["question.lamp: must be the index of one of lamps, or its label"]],
    [
      known,
      { ask: "count-lit", lamp: "1" },
      ["question.lamp: not a member of a question count-lit"],
    ],
    [
      known,
      { ask: "lit", lamp: "1" },
      ["inputs[1].on: lit reads the state of every switch it needs"],
    ],
    [
      known,
      { ask: "lit", lamp: "2" },
      ["lamps[1].lit: the lamp is drawn lit; lit asks of lamps with a question mark"],
    ],
    [
      known,
      { ask: "flip", lamp: "2" },
      ["inputs[1].on: flip reads the state of every switch it needs"],
    ],
    [
      gallery[16],
      { ask: "lit", lamp: "2" },
      [
        "gates[1].type: lit reads boxes that show their word",
        "lamps[1].lit: the lamp is drawn lit; lit asks of lamps with a question mark",
      ],
    ],
    [
      tried,
      { ask: "count-lit" },
      ["trials: count-lit reads the switches as drawn; leave the trials out"],
    ],
    [
      tried,
      { ask: "count-settings" },
      ["trials: count-settings sets the switches drawn; leave the trials out"],
    ],
    [
      gallery[16],
      { ask: "count-settings" },
      [
        "gates: count-settings reads boxes that show their word, and one shows a question mark",
        "inputs: count-settings sets switches that show no state, and every one shows its state",
      ],
    ],
    [
      known,
      { ask: "which-lights", lamp: "1" },
      ["inputs[0].on: which-lights sets every switch by the options"],
      undefined,
      texts("B"),
    ],
    [
      unknown(),
      { ask: "which-lights", lamp: "1" },
      [
        'options[1]: which-lights reads options that name the switches on, as {"text": "A and C"} or {"text": "none"}',
        'options[2]: which-lights reads options that name the switches on, as {"text": "A and C"} or {"text": "none"}',
      ],
      undefined,
      [...texts("A", "D"), { number: 2 }, told],
    ],
    [
      unknown(),
      { ask: "fewest-on" },
      [
        "question.lamp: fewest-on names the lamp to light",
        "question.lamp: fewest-on with no lamp keeps the lamps as drawn, and none is drawn",
      ],
    ],
    [
      unknown(),
      { ask: "which-on" },
      ["question.lamp: which-on with no lamp keeps the lamps as drawn, and none is drawn"],
    ],
    [
      known,
      { ask: "count-settings", lamp: "2" },
      ["question.lamp: lamp 2 is drawn lit; ask of a lamp with a question mark"],
    ],
    [
      unknown(),
      { ask: "count-settings", lamp: "1", lit: "yes" },
      ["question.lit: must be true or false"],
    ],
    [
      known,
      { ask: "trial-lamp", trial: 1, lamp: "1" },
      ["trials: trial-lamp reads a table of trials, and there is none"],
    ],
    [tried, { ask: "trial-lamp", trial: 3, lamp: "1" }, ["question.trial: must be from 1 to 2"]],
    [
      tried,
      { ask: "trial-lamp", trial: 1, lamp: "1" },
      ["question.lamp: trial 1 shows lamp 1 lit; ask of a question mark"],
    ],
    [
      tried,
      { ask: "trial-on", trial: 2 },
      ["question.trial: trial 2 shows every switch; ask of a row with a question mark"],
    ],
    [
      known,
      { ask: "box", box: 1 },
      ["question.box: box 1 shows its word; ask of a box with a question mark"],
    ],
    [known, { ask: "box", box: 2 }, ["question.box: must be from 1 to 1"]],
    [
      known,
      { ask: "drives", lamp: "1" },
      ['style: drives reads hidden wires, in the style "hidden"'],
    ],
    [hidden, { ask: "count-lit" }, ["style: count-lit reads the wires, and these are hidden"]],
    [hidden, { ask: "box", box: 1 }, ["style: box reads the wires, and these are hidden"]],
  ];
  for (const [scene, question, problems, givens, options] of cases)
    assert.deepEqual(refused(scene, question, givens, options), problems, JSON.stringify(question));
});

test("a task with no scene is refused, and the facts are every switch, box, lamp and trial", () => {
  assert.deepEqual(circuitSolver.check({ ask: "count-lit" }, undefined, undefined), [
    "scene: count-lit reads a scene of a circuit, and the task has none",
  ]);
  assert.equal(circuitSolver.solve(undefined, { ask: "count-lit" }, {}).proved, false);
  assert.deepEqual(circuitSolver.facts(gallery[3]!), [
    "inputs[0]",
    "inputs[1]",
    "gates[0]",
    "gates[1]",
    "lamps[0]",
    "lamps[1]",
    "trials[0]",
    "trials[1]",
    "trials[2]",
  ]);
  // Lamp 2 of scene 0 is a fact a question about lamp 1 does not read: the gate refuses the task.
  const extra = {
    solver: "circuit",
    scene: gallery[0],
    question: { ask: "lit", lamp: "1" },
    options: [{ truth: true }, { truth: false }],
    key: 1,
  };
  assert.deepEqual(checkTask(extra), [
    "scene: gates[1] is a fact the solver did not read; the task does not need it",
    "scene: lamps[1] is a fact the solver did not read; the task does not need it",
  ]);
});

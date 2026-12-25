import assert from "node:assert/strict";
import { test } from "node:test";
import type { GearsScene } from "../src/kinds/gears.ts";
import { check, SceneError } from "../src/render.ts";
import { gearsSolver } from "../src/solve/gears.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("gears") as GearsScene[];
const ask = (scene: unknown, question: unknown) => prove("gears", scene, question);
const answer = (scene: unknown, question: unknown) => {
  const proof = ask(scene, question);
  assert.ok(proof.proved, JSON.stringify(question));
  return proof.answer;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("gears", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const texts = (...ts: string[]) => ts.map((text) => ({ text }));
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));

/** spinOfPushed is whether the pushed wheel of a gallery picture turns: all but the locked ring's do. */
const spinOfPushed = (scene: GearsScene) => (scene === gallery[13] ? "not at all" : "turns");

/** spinOf is which way the solver says a wheel turns, with no arrow and no "?" on it. */
function spinOf(scene: GearsScene, id: string): string {
  const bare = {
    ...scene,
    gears: scene.gears.map((w) => ({ ...w, ask: undefined })),
  };
  const proof = ask(bare, { ask: "turn-of", of: id });
  assert.ok(proof.proved && "text" in proof.answer);
  return proof.answer.text;
}

test("turn-of tells the asked gear of every gallery picture with a question mark", () => {
  const asked = [
    [0, "anticlockwise"],
    [1, "anticlockwise"],
    [3, "clockwise"],
    [6, "clockwise"],
    [9, "clockwise"],
    [11, "anticlockwise"],
    [12, "anticlockwise"],
  ] as const;
  for (const [n, turn] of asked) {
    assert.deepEqual(answer(gallery[n], { ask: "turn-of" }), { text: turn }, `scene ${n}`);
    const task = {
      solver: "gears",
      scene: gallery[n],
      question: { ask: "turn-of" },
      options: texts("clockwise", "anticlockwise", "not at all"),
      key: turn === "clockwise" ? 0 : 1,
    };
    for (const turned of turns(task)) assert.deepEqual(checkTask(turned), [], `scene ${n}`);
  }
});

test("a gear joined to no pushed wheel, and every wheel of a ring that locks, does not turn", () => {
  assert.deepEqual(answer(gallery[5], { ask: "turn-of", of: "D" }), { text: "not at all" });
  assert.deepEqual(answer(gallery[13], { ask: "turn-of", of: "B" }), { text: "not at all" });
  assert.deepEqual(answer(gallery[13], { ask: "turn-of", of: "C" }), { text: "not at all" });
  // Wheels D and E of scene 10 are a train of their own, pushed by an arrow of their own.
  assert.deepEqual(answer(gallery[10], { ask: "turn-of", of: "E" }), { text: "clockwise" });
});

test("the turns agree with the kind: every arrow the solver gives passes the kind's check", () => {
  let checked = 0;
  for (const [n, scene] of gallery.entries()) {
    if (!scene.gears.some((w) => w.turn) || n === 13) continue;
    const spins = scene.gears.map((w) => (w.turn ? w.turn : spinOf(scene, w.id)));
    for (const [i, w] of scene.gears.entries()) {
      if (w.turn) continue;
      const one = (turn: string) => ({
        ...scene,
        gears: scene.gears.map((o, k) => (k === i ? { ...o, ask: undefined, turn } : o)),
      });
      // The kind refuses an arrow that disagrees with the arrow of its train in these words.
      const wrong = (turn: string) =>
        check(one(turn)).some((p) => /\.turn: .* turns (anti)?clockwise, as /.test(p));
      if (spins[i] === "not at all") {
        // A wheel no arrow pushes takes an arrow either way: it is in no pushed train.
        assert.equal(wrong("clockwise") || wrong("anticlockwise"), false, `${n} ${w.id}`);
      } else {
        const other = spins[i] === "clockwise" ? "anticlockwise" : "clockwise";
        assert.equal(wrong(spins[i]!), false, `${n} ${w.id}`);
        assert.equal(wrong(other), true, `${n} ${w.id}`);
      }
      checked++;
    }
  }
  assert.ok(checked >= 20);
});

test("same-way-as names the gears that turn with a gear, by their labels; how-many-same-way counts them", () => {
  assert.deepEqual(answer(gallery[2], { ask: "same-way-as" }), { text: "C and E" });
  assert.deepEqual(answer(gallery[2], { ask: "same-way-as", of: "B" }), { text: "D" });
  assert.deepEqual(answer(gallery[2], { ask: "how-many-same-way" }), { number: 2 });
  assert.deepEqual(answer(gallery[5], { ask: "same-way-as" }), { text: "C and E" });
  assert.deepEqual(answer(gallery[4], { ask: "same-way-as" }), { text: "none" });
  assert.deepEqual(answer(gallery[10], { ask: "same-way-as", of: "A" }), { text: "C and E" });
  assert.deepEqual(answer(gallery[10], { ask: "how-many-same-way", of: "B" }), { number: 2 });
  const four = {
    kind: "gears",
    gears: ["A", "B", "C", "D", "E", "F", "G"].map((id, i) => ({
      id,
      teeth: 10,
      label: id,
      ...(i === 0 ? { turn: "clockwise" } : { next: "ABCDEF"[i - 1], at: "right" }),
    })),
  };
  assert.deepEqual(answer(four, { ask: "same-way-as" }), { text: "C, E and G" });
  const proof = ask(gallery[2], { ask: "same-way-as" });
  assert.deepEqual(proof.reads, gearsSolver.facts(gallery[2]!));
  assert.deepEqual(ask(gallery[4], { ask: "how-many-same-way" }).reads, [
    "gears[0]",
    "gears[1]",
    "gears[2]",
    "belts[0]",
    "belts[1]",
  ]);
});

const chain = {
  kind: "gears",
  gears: [
    { id: "A", teeth: 12, color: "red", label: "A", turn: "clockwise" },
    { id: "B", teeth: 10, color: "blue", label: "B", next: "A", at: "right" },
    { id: "C", teeth: 12, color: "green", label: "C", next: "B", at: "right" },
    { id: "D", teeth: 10, color: "yellow", label: "D", next: "C", at: "right" },
  ],
};
const zigzag = {
  kind: "gears",
  gears: [
    { id: "R", teeth: 12, color: "red", turn: "clockwise" },
    { id: "B", teeth: 10, color: "blue", next: "R", at: "down-right" },
    { id: "G", teeth: 12, color: "green", next: "B", at: "up-right" },
    { id: "Y", teeth: 10, color: "yellow", next: "G", at: "down-right" },
    { id: "P", teeth: 12, color: "purple", next: "Y", at: "right", gap: 10 },
  ],
};

test("the topic's examples of gears prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: chain,
      question: { ask: "same-way-as", of: "A" },
      options: texts("B", "C", "D", "B and C", "B, C and D"),
      key: 1,
    },
    {
      scene: zigzag,
      question: { ask: "how-many-same-way" },
      options: numbers(0, 1, 2, 3, 4),
      key: 1,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "gears", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
  assert.deepEqual(answer(zigzag, { ask: "turn-of", of: "P" }), { text: "not at all" });
});

/** A closed ring of n gears of 8 teeth, each at its angle from the one before, with an arrow on the first. */
const ringOf = (n: number, at: number[]) =>
  Array.from({ length: n }, (_, i) => ({
    id: "ABCDEF"[i],
    teeth: 8,
    ...(i === 0 ? { turn: "clockwise" } : { next: "ABCDEF"[i - 1], at: at[i - 1] }),
  }));

test("how-many-turn counts every wheel that turns: not those of a ring that locks, nor a chain unpushed", () => {
  const q = { ask: "how-many-turn" };
  const five = ringOf(5, [36, 108, 180, 252]);
  const chainOf = (turn?: string) => [
    { id: "X", teeth: 8, next: "C", at: "right", gap: 20, ...(turn ? { turn } : {}) },
    { id: "Y", teeth: 8, next: "X", at: "right" },
    { id: "Z", teeth: 8, next: "Y", at: "right" },
  ];
  const locked = { kind: "gears", gears: [...five, ...chainOf("anticlockwise")] };
  assert.deepEqual(check(locked), []);
  const proof = ask(locked, q);
  assert.deepEqual(proof, {
    proved: true,
    answer: { number: 3 },
    reads: gearsSolver.facts(locked as GearsScene),
  });
  const task = { solver: "gears", scene: locked, question: q, options: numbers(0, 2, 3, 5, 8) };
  for (const t of turns({ ...task, key: 2 })) assert.deepEqual(checkTask(t), []);
  assert.deepEqual(answer({ kind: "gears", gears: [...five, ...chainOf()] }, q), { number: 0 });
  const six = { kind: "gears", gears: ringOf(6, [30, 90, 150, 210, 270]) };
  assert.deepEqual(check(six), []);
  assert.deepEqual(answer(six, q), { number: 6 });
  assert.deepEqual(answer(zigzag, q), { number: 4 });
  // It counts what turn-of says of each wheel, whatever the picture.
  for (const [n, scene] of gallery.entries()) {
    if (!scene.gears.some((w) => w.turn) || scene.gears.some((w) => w.ask)) continue;
    const spins = scene.gears.map((w) => (w.turn ? spinOfPushed(scene) : spinOf(scene, w.id)));
    const turning = spins.filter((s) => s !== "not at all").length;
    assert.deepEqual(answer(scene, q), { number: turning }, `scene ${n}`);
  }
  assert.deepEqual(refused(gallery[8], q), [
    "gears: no wheel shows an arrow, so nothing tells which way the train is pushed",
  ]);
  assert.deepEqual(refused(gallery[1], q), [
    "gears[2].ask: a question mark asks of one gear, and how-many-turn of all; leave it out",
  ]);
  assert.deepEqual(refused(zigzag, { ...q, of: "R" }, { turn: 1 }), [
    "givens.turn: not a member of the givens of this solver, which takes none",
    "question.of: not a member of a question how-many-turn",
  ]);
  assert.deepEqual(refused(undefined, q), [
    "scene: how-many-turn reads a scene of gears, and the task has none",
  ]);
});

test("a question the picture answers, or one that names no gear, is refused with its path", () => {
  assert.deepEqual(refused(chain, { ask: "turn-of" }), [
    "question.of: name the gear by its id, for no gear shows a question mark",
  ]);
  assert.deepEqual(refused(chain, { ask: "turn-of", of: "Z" }, { turn: 1 }), [
    "givens.turn: not a member of the givens of this solver, which takes none",
    "question.of: no wheel has the id Z",
  ]);
  assert.deepEqual(refused(chain, { ask: "turn-of", of: 3 }), ["question.of: must be a text"]);
  assert.deepEqual(refused(chain, { ask: "spin" }), [
    "question.ask: must be one of turn-of, same-way-as, how-many-same-way, how-many-turn",
  ]);
  assert.deepEqual(refused(gallery[1], { ask: "turn-of", of: "A" }), [
    "question.of: A shows its arrow, so the picture answers",
    "question.of: the question mark stands on C",
  ]);
  assert.deepEqual(refused(gallery[8], { ask: "turn-of", of: "B" }), [
    "gears: no wheel shows an arrow, so nothing tells which way the train is pushed",
  ]);
  assert.deepEqual(refused(gallery[10], { ask: "same-way-as" }), [
    "question.of: name the gear by its id, for the arrow is not on one gear alone",
  ]);
  assert.deepEqual(refused(gallery[1], { ask: "how-many-same-way" }), [
    "gears[2].ask: a question mark asks of one gear, as turn-of does; leave it out",
  ]);
  assert.deepEqual(refused(gallery[13], { ask: "same-way-as" }), [
    "question.of: A does not turn, so no gear turns the way it turns; ask turn-of",
    "question.ask: same-way-as names gears by their labels, and gears[0] has none",
  ]);
  const twins = {
    ...chain,
    gears: chain.gears.map((w, i) => ({ ...w, label: i === 3 ? "C" : w.label })),
  };
  assert.deepEqual(refused(twins, { ask: "same-way-as" }), [
    "question.ask: same-way-as names gears by their labels, and two share one",
  ]);
  const shown = {
    ...chain,
    gears: chain.gears.map((w, i) => (i === 2 ? { ...w, turn: "clockwise" } : w)),
  };
  assert.deepEqual(refused(shown, { ask: "how-many-same-way" }), [
    "gears[2].turn: C shows the turn of its train again, after A, which is what a question asks; leave it out",
    "question.of: name the gear by its id, for the arrow is not on one gear alone",
  ]);
});

test("the solver reads no missing scene, and lists its questions", () => {
  assert.equal(gearsSolver.solve(undefined, { ask: "turn-of" }, {}).proved, false);
  assert.deepEqual(gearsSolver.questions, [
    "turn-of",
    "same-way-as",
    "how-many-same-way",
    "how-many-turn",
  ]);
});

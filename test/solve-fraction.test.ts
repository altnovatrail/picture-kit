import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { fractionSolver } from "../src/solve/fraction.ts";
import { prove } from "../src/solve/index.ts";
import { examples } from "./uses.ts";

const gallery = examples("fraction");
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("fraction", scene, question);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: unknown) => {
  try {
    prove("fraction", scene, question);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const flags = gallery[11];
const bar = gallery[12];
const scene = (...figures: object[]) => ({ kind: "fraction", figures });

test("which-figure-share names the one figure coloured a half or a quarter, reading every figure", () => {
  assert.deepEqual(
    prove("fraction", flags, { ask: "which-figure-share", share: "1/4", color: "red" }),
    {
      proved: true,
      answer: { text: "A" },
      reads: [
        "figures[0]",
        "figures[1]",
        "figures[2]",
        "figures[3]",
        "figures[4]",
        "figures[0].label",
        "figures[1].label",
        "figures[2].label",
        "figures[3].label",
        "figures[4].label",
      ],
    },
  );
  // With no colour named, every part that is not white is coloured.
  const two = scene(
    { shape: "circle", parts: ["red", "blue", "white", "white"], label: "A" },
    { shape: "circle", parts: ["red", "white", "white", "white"], label: "B" },
  );
  assert.deepEqual(answer(two, { ask: "which-figure-share", share: "1/2" }), { text: "A" });
  assert.deepEqual(answer(two, { ask: "which-figure-share", share: "1/4", color: "blue" }), {
    text: "A",
  });
});

test("parts-to-colour counts the equal parts still to colour for a half or a quarter", () => {
  assert.deepEqual(prove("fraction", bar, { ask: "parts-to-colour", share: "1/2" }), {
    proved: true,
    answer: { number: 3 },
    reads: ["figures[0]"],
  });
  assert.deepEqual(answer(bar, { ask: "parts-to-colour", share: "1/4", color: "red" }), {
    number: 1,
  });
  const many = scene(
    { shape: "bar", parts: ["red", "white", "white", "white"], label: "A" },
    { shape: "rectangle", grid: [Array(4).fill("white"), Array(4).fill("white")], label: "B" },
  );
  assert.deepEqual(answer(many, { ask: "parts-to-colour", share: "1/4", figure: "B" }), {
    number: 2,
  });
  assert.deepEqual(answer(many, { ask: "parts-to-colour", share: "1/4", figure: 0 }), {
    number: 0,
  });
});

test("each wrong question or scene is refused with its path", () => {
  assert.deepEqual(refused(flags, { ask: "which-figure-share", share: "1/3" }), [
    "question.share: must be one of 1/2, 1/4",
  ]);
  assert.deepEqual(refused(flags, { ask: "which-figure-share", share: "1/2", color: "teal" }), [
    "question.color: must be a colour of the scene",
  ]);
  assert.deepEqual(refused(flags, { ask: "which-figure-share", share: "1/2", color: "blue" }), [
    "question.color: no part of the figures is blue",
  ]);
  assert.deepEqual(refused(flags, { ask: "which-figure-share", share: "1/2", color: "red" }), [
    "question.share: 2 figures are coloured 1/2; exactly one must be",
  ]);
  assert.deepEqual(refused(bar, { ask: "which-figure-share", share: "1/2" }), [
    "question.ask: which-figure-share needs two figures or more",
    "question.ask: which-figure-share names a figure by its label, and figures[0] has none",
  ]);
  assert.deepEqual(refused(flags, { ask: "parts-to-colour", share: "1/2" }), [
    "question.figure: the scene has several figures; name one",
  ]);
  assert.deepEqual(refused(flags, { ask: "parts-to-colour", share: "1/2", figure: "B" }), [
    "figures[1]: parts-to-colour counts parts, and its parts are not all equal",
  ]);
  assert.deepEqual(refused(flags, { ask: "parts-to-colour", share: "1/2", figure: "D" }), [
    "figures[3]: 3 parts make no 1/2 in whole parts",
  ]);
  assert.deepEqual(refused(flags, { ask: "parts-to-colour", share: "1/4", figure: "E" }), [
    "figures[4]: 2 parts are coloured already, more than 1/4",
  ]);
  assert.deepEqual(refused(flags, { ask: "parts-to-colour", share: "1/4", figure: 7 }), [
    "question.figure: there is no figures[7]",
  ]);
  assert.deepEqual(refused(undefined, { ask: "parts-to-colour", share: "1/2" }), [
    "scene: parts-to-colour reads a scene of fraction, its figures and their parts, and the task has none",
  ]);
});

test("the facts of fraction are its figures, and a missing scene proves nothing", () => {
  assert.deepEqual(fractionSolver.facts(bar as never), ["figures[0]"]);
  assert.equal(
    fractionSolver.solve(undefined, { ask: "parts-to-colour", share: "1/2" }, undefined).proved,
    false,
  );
});

import assert from "node:assert/strict";
import { test } from "node:test";
import type { GaugesScene } from "../src/kinds/gauges.ts";
import { SceneError } from "../src/render.ts";
import { gaugesSolver } from "../src/solve/gauges.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("gauges") as GaugesScene[];
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const texts = (...ts: string[]) => ts.map((text) => ({ text }));
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("gauges", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const ruler = (objects: object[], more: object = {}) => ({
  kind: "gauges",
  instrument: "ruler",
  gauges: [{ from: 0, to: 20, unit: "cm", objects, ...more }],
});
const laid = (from: number, to: number, label?: string) => ({
  object: "stick",
  from,
  to,
  ...(label ? { label } : {}),
});

test("the topic's ruler tasks prove their keys under every order of the options", () => {
  const tasks = [
    { scene: gallery[11], question: { ask: "length" }, options: numbers(8, 9, 13, 5, 18) },
    {
      scene: gallery[12],
      question: { ask: "longer-by", a: "A", b: "B" },
      options: numbers(7, 15, 8, 4, 12),
    },
    {
      scene: gallery[13],
      question: { ask: "longest" },
      options: [...texts("C", "A", "B"), { text: "They are all as long" }],
    },
  ];
  for (const t of tasks)
    for (const turned of turns({ solver: "gauges", ...t, key: 0 }))
      assert.deepEqual(checkTask(turned), []);
});

test('five options: four things and "they are all as long", or five things on one ruler', () => {
  const four = ruler([laid(1, 6, "A"), laid(2, 9, "B"), laid(3, 7, "C"), laid(12, 15, "D")]);
  const five = ruler([...four.gauges[0]!.objects, laid(10, 20, "E")]);
  const tasks = [
    {
      scene: four,
      question: { ask: "longest" },
      options: [...texts("B", "A", "C", "D"), { text: "They are all as long" }],
    },
    { scene: five, question: { ask: "shortest" }, options: texts("D", "A", "B", "C", "E") },
  ];
  for (const t of tasks)
    for (const turned of turns({ solver: "gauges", ...t, key: 0 }))
      assert.deepEqual(checkTask(turned), []);
});

test("every question reads the things it measures and their rulers' scales", () => {
  const proof = prove("gauges", gallery[12], { ask: "longer-by", a: "A", b: "B" });
  assert.deepEqual(proof.proved && proof.answer, { number: 7 });
  assert.deepEqual(unread(gaugesSolver.facts(gallery[12]!), proof.reads), []);
  const shortest = prove("gauges", gallery[13], { ask: "shortest" });
  assert.deepEqual(shortest.proved && shortest.answer, { text: "A" });
  const named = prove("gauges", gallery[13], { ask: "length", object: "C" });
  assert.deepEqual(named.proved && named.answer, { number: 8 });
  assert.deepEqual(unread(gaugesSolver.facts(gallery[13]!), named.reads), [
    "gauges[0].objects[0]",
    "gauges[0].objects[1]",
  ]);
  const two = {
    kind: "gauges",
    instrument: "ruler",
    gauges: [
      { from: 0, to: 10, unit: "cm", objects: [laid(2, 9, "A")] },
      { from: 30, to: 40, unit: "cm", objects: [laid(31, 35, "B")] },
    ],
  };
  const across = prove("gauges", two, { ask: "longer-by", a: "A", b: "B" });
  assert.deepEqual(across.proved && across.answer, { number: 3 });
});

test("a question the rulers do not fit is refused, saying why", () => {
  assert.deepEqual(refused(ruler([laid(0, 6)]), { ask: "length" }), [
    "gauges[0].objects[0].from: lies from the mark 0, so the mark at its end is its length; lay it from another mark",
  ]);
  assert.deepEqual(refused(ruler([laid(2, 6, "A"), laid(3, 9, "B")]), { ask: "length" }), [
    "question.object: the rulers hold 2 things; name the one measured by its label",
  ]);
  assert.deepEqual(refused(ruler([laid(2, 6, "A")]), { ask: "length", object: "Z" }), [
    "question.object: no thing is labelled Z",
  ]);
  assert.deepEqual(
    refused(ruler([laid(2, 6, "A"), laid(3, 9, "A")]), { ask: "length", object: "A" }),
    ["question.object: 2 things are labelled A"],
  );
  assert.deepEqual(
    refused(ruler([laid(2, 6, "A"), laid(3, 9, "B")]), { ask: "longer-by", a: "A", b: "B" }),
    ["question.a: is 4 long and b 6; a must be the longer"],
  );
  assert.deepEqual(refused(ruler([laid(2, 6, "A")]), { ask: "longer-by", a: "A", b: "A" }), [
    "question.b: is the thing a; compare two things",
  ]);
  const units = {
    kind: "gauges",
    instrument: "ruler",
    gauges: [
      { from: 0, to: 10, unit: "cm", objects: [laid(2, 9, "A")] },
      { from: 0, to: 10, unit: "m", objects: [laid(3, 5, "B")] },
    ],
  };
  assert.deepEqual(refused(units, { ask: "longer-by", a: "A", b: "B" }), [
    "question.b: its ruler is in m, and a's in cm",
  ]);
  assert.deepEqual(refused(units, { ask: "longest" }), [
    "gauges: the rulers are in different units; longest compares lengths in one",
  ]);
  assert.deepEqual(refused(ruler([laid(2, 6, "A")]), { ask: "longest" }), [
    "gauges: longest compares two things or more",
  ]);
  assert.deepEqual(refused(ruler([laid(2, 6, "A"), laid(3, 9)]), { ask: "shortest" }), [
    "gauges[0].objects[1].label: shortest names a thing by its label; give it one",
  ]);
  assert.deepEqual(refused(ruler([laid(2, 6, "A"), laid(3, 9, "A")]), { ask: "shortest" }), [
    "gauges: shortest names a thing by its label, and two things share one",
  ]);
  assert.deepEqual(refused(ruler([laid(2, 6, "A"), laid(3, 7, "B")]), { ask: "longest" }), [
    "gauges: gauges[0].objects[0] and gauges[0].objects[1] are the longest alike; longest has one answer",
  ]);
  const bare = { kind: "gauges", instrument: "ruler", gauges: [{ from: 0, to: 20 }] };
  assert.deepEqual(refused(bare, { ask: "length" }), [
    "gauges: no thing lies along a ruler; give a ruler objects",
  ]);
  const jug = { kind: "gauges", instrument: "jug", gauges: [{ from: 0, to: 10, value: 4 }] };
  assert.deepEqual(refused(jug, { ask: "length" }), [
    "instrument: length measures things along a ruler, not jugs",
  ]);
  assert.deepEqual(refused(ruler([laid(2, 6)]), { ask: "length" }, { of: 1 }), [
    "givens.of: not a member of the givens of this solver, which takes none",
  ]);
  assert.deepEqual(refused(undefined, { ask: "length" }), [
    "scene: length reads a scene of gauges, the rulers, and the task has none",
  ]);
  assert.deepEqual(refused(ruler([laid(2, 6)]), { ask: "volume" }), [
    "question.ask: must be one of length, longer-by, longest, shortest",
  ]);
  assert.equal(gaugesSolver.solve(undefined, { ask: "longest" }, {}).proved, false);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import type { MapScene } from "../src/kinds/map.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { mapSolver } from "../src/solve/map.ts";
import { unread } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("map") as MapScene[];
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("map", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("map", scene, question);
  return proof.proved ? proof.answer : proof;
};
const road = (from: string, to: string, label?: string, more: object = {}) => ({
  from,
  to,
  ...(label === undefined ? {} : { label }),
  ...more,
});
/** A square of four places, A top left, B top right, C bottom right, D bottom left. */
const square = (roads: object[], more: object = {}) => ({
  kind: "map",
  places: [
    { id: "A", at: [0, 0] },
    { id: "B", at: [3, 0] },
    { id: "C", at: [3, 3] },
    { id: "D", at: [0, 3] },
  ],
  roads,
  ...more,
});

test("the topic's maps prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: gallery[24],
      question: { ask: "shortest-length", from: "H", to: "T" },
      options: numbers(56, 63, 16, 41, 119),
    },
    {
      scene: gallery[25],
      question: { ask: "road-length", total: 70 },
      options: numbers(25, 45, 70, 115, 52),
    },
  ];
  for (const t of tasks)
    for (const turned of turns({ solver: "map", ...t, key: 0 }))
      assert.deepEqual(checkTask(turned), []);
  const proof = prove("map", gallery[25], { ask: "road-length", total: 70 });
  assert.deepEqual(unread(mapSolver.facts(gallery[25]!), proof.reads), []);
});

test("route-length adds the roads of a route, named or highlighted", () => {
  const roads = [road("A", "B", "12 m"), road("B", "C", "9 m"), road("C", "D", "14 m")];
  assert.deepEqual(
    answer(square(roads, { route: ["A", "B", "C", "D"] }), { ask: "route-length" }),
    {
      number: 35,
    },
  );
  assert.deepEqual(answer(square(roads), { ask: "route-length", through: ["D", "C", "B"] }), {
    number: 23,
  });
  const ring = [...roads, road("D", "A", "30 m")];
  assert.deepEqual(answer(square(ring), { ask: "shortest-length", from: "A", to: "D" }), {
    number: 30,
  });
  assert.deepEqual(
    answer(square([road("A", "B", "12 m"), road("B", "C", "?")]), {
      ask: "road-length",
      through: ["A", "B", "C"],
      total: 50,
    }),
    { number: 38 },
  );
});

test("a route the roads do not make, or a question the map does not fit, is refused", () => {
  const roads = [road("A", "B", "12 m"), road("B", "C", "?"), road("C", "D", "14 m")];
  assert.deepEqual(refused(square(roads), { ask: "route-length" }), [
    "question.through: the scene highlights no route; name its places in order",
  ]);
  assert.deepEqual(refused(square(roads), { ask: "route-length", through: ["A", "D"] }), [
    "question.through[1]: no road joins A and D",
  ]);
  assert.deepEqual(refused(square(roads), { ask: "route-length", through: ["A", "Z"] }), [
    "question.through[1]: must name a place by its id",
  ]);
  assert.deepEqual(refused(square(roads), { ask: "route-length", through: ["A", "B", "C"] }), [
    'roads[1].label: route-length reads its length, as "25 m"',
  ]);
  assert.deepEqual(refused(square(roads), { ask: "road-length", through: ["A", "B"], total: 20 }), [
    'roads: road-length asks the one road labelled "?" of the route, and 0 are',
  ]);
  assert.deepEqual(
    refused(square(roads), { ask: "road-length", through: ["A", "B", "C"], total: 12 }),
    ['question.total: leaves 0 for the road "?"; it is at least 1'],
  );
  assert.deepEqual(refused(square(roads), { ask: "shortest-length", from: "A", to: "D" }), [
    'roads[1].label: shortest-length reads its length, as "25 m"',
  ]);
  const units = [road("A", "B", "12 m"), road("B", "C", "90 cm")];
  assert.deepEqual(refused(square(units), { ask: "route-length", through: ["A", "B", "C"] }), [
    "roads: lengths in two units; give every road one",
  ]);
  const apart = [road("A", "B", "12 m"), road("C", "D", "14 m")];
  assert.deepEqual(refused(square(apart), { ask: "shortest-length", from: "A", to: "D" }), [
    "question.to: no way leads from A to D",
  ]);
  assert.deepEqual(refused(square(apart), { ask: "shortest-length", from: "A", to: "A" }), [
    "question.to: is the place from; a way joins two places",
  ]);
  assert.deepEqual(refused(square(apart), { ask: "shortest-length", from: "A", to: "Q" }), [
    "question.to: must name a place by its id",
  ]);
  const arrows = [road("A", "B", "12 m", { arrow: true })];
  assert.deepEqual(
    refused(square(arrows, { sea: true }), { ask: "route-length", through: ["A", "B"] }),
    [
      "sea: the questions of lengths read roads on land",
      "roads[0].arrow: a road of lengths goes both ways",
    ],
  );
  assert.deepEqual(refused(undefined, { ask: "route-length" }), [
    "scene: route-length reads a scene of map, the places and their roads, and the task has none",
  ]);
  assert.equal(mapSolver.solve(undefined, { ask: "route-length" }, {}).proved, false);
});

test("shortest-length tries at most twelve ways", () => {
  const places = Array.from({ length: 6 }, (_, i) => ({
    id: `P${i}`,
    at: [i % 3, Math.floor(i / 3)],
  }));
  const roads = [];
  for (let i = 0; i < 6; i++)
    for (let j = i + 1; j < 6; j++) {
      const [a, b] = [places[i]!.at, places[j]!.at];
      if (Math.abs(a[0]! - b[0]!) + Math.abs(a[1]! - b[1]!) === 1)
        roads.push(road(`P${i}`, `P${j}`, "5 m"));
    }
  roads.push(road("P0", "P4", "7 m"), road("P1", "P3", "7 m"), road("P1", "P5", "7 m"));
  assert.deepEqual(
    refused({ kind: "map", places, roads }, { ask: "shortest-length", from: "P0", to: "P5" }),
    ["roads: more than 12 ways lead from P0 to P5"],
  );
});

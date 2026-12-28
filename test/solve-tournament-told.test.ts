import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { rivals } from "../src/solve/tournament-told.ts";
import { turns } from "./uses.ts";

const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const ask = (question: unknown, givens?: unknown, scene?: unknown) =>
  prove("tournament", scene, question, givens);
const answer = (...task: Parameters<typeof ask>) => {
  const proof = ask(...task);
  assert.ok(proof.proved, JSON.stringify([task, proof]));
  return (proof.answer as { number: number }).number;
};
const refused = (...task: Parameters<typeof ask>) => {
  try {
    ask(...task);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
/** column is a table that shows the points at the end and no match. */
const column = (points: (number | "?" | null)[], rule = "3-1-0") => ({
  kind: "tournament",
  rule,
  show: "points",
  teams: ["Black", "Blue", "Grey", "White", "Green"].slice(0, points.length),
  cells: points.map(() => points.map(() => null)),
  points,
});
const draws = { ask: "draws-from-points" };
const total = { ask: "total" };
const out = { ask: "knock-out" };

test("total and draws-from-points with no table lead from the draws to the points and back", () => {
  const rule = "3-1-0";
  assert.equal(answer(total, { teams: 10, rule, draws: 12 }), 123);
  assert.equal(answer(total, { teams: 10, rule: "2-1-0", draws: 12 }), 90);
  assert.equal(answer(total, { teams: 10, rule: "2-1-0" }), 90);
  assert.equal(answer(total, { teams: 6, rule, draws: 30, twice: true }), 60);
  assert.equal(answer(draws, { teams: 6, rule, points: 41 }), 4);
  assert.equal(answer(draws, { teams: 8, rule, points: 76 }), 8);
  assert.equal(answer(draws, { teams: 6, rule, points: 90, twice: true }), 0);
  assert.equal(answer(draws, { teams: 6, rule, points: 30 }), 15);
  for (const points of [29, 46])
    assert.deepEqual(ask(draws, { teams: 6, rule, points }), {
      proved: false,
      candidates: [],
      why: `15 matches give from 30 to 45 points in all, not ${points}`,
      reads: [],
    });
  for (let teams = 2; teams <= 20; teams++)
    for (const d of [0, 1]) {
      const points = answer(total, { teams, rule, draws: d });
      assert.equal(points, (3 * teams * (teams - 1)) / 2 - d);
      assert.equal(answer(draws, { teams, rule, points }), d);
    }
  const task = {
    solver: "tournament",
    question: draws,
    givens: { teams: 8, rule, points: 76 },
    options: numbers(4, 8, 20, 28, 32),
    key: 1,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});

test("draws-from-points of a table is answered over every table that fits", () => {
  assert.equal(answer(draws, undefined, column([7, 4, 4, 1])), 2);
  assert.equal(answer(draws, undefined, column([6, 2, 2, null])), 3);
  assert.deepEqual(ask(draws, undefined, column([7, 4, 4, 1])).reads, [
    "teams",
    ...[0, 1, 2, 3].map((i) => `points[${i}]`),
  ]);
  const open = ask(draws, undefined, column([4, 4, 3, null]));
  assert.ok(!open.proved);
  const found = open.candidates.map((c) => (c as { number: number }).number);
  assert.deepEqual(found.sort(), [1, 2, 3]);
  // By 2-1-0 the points of all tell nothing, but those of a team may: 4 points of 2 games are wins.
  assert.equal(answer(draws, undefined, column([4, 2, 0], "2-1-0")), 0);
  const drawn = {
    ...column([1, 4, 2]),
    show: "results",
    cells: [
      [null, "L", "D"],
      ["W", null, null],
      ["D", null, null],
    ],
  };
  assert.equal(answer(draws, undefined, drawn), 2);
  const task = {
    solver: "tournament",
    scene: column([6, 2, 2, null]),
    question: draws,
    options: numbers(1, 2, 3, 4, 5),
    key: 2,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  assert.deepEqual(refused(draws, undefined, column([6, 2, 2, "?"])), [
    'question.ask: draws-from-points reads no "?"; leave what is not shown null',
  ]);
  const { points: _, ...bare } = column([0, 0, 0]);
  assert.deepEqual(refused(draws, undefined, { ...bare, show: "results", playing: true }), [
    "playing: draws-from-points counts the draws of a tournament that is over",
  ]);
  assert.deepEqual(refused(draws, { teams: 4 }, column([7, 4, 4, 1])), [
    "givens.teams: not a member of the givens of a task with a table, which takes none",
  ]);
  assert.deepEqual(refused(total, { teams: 4 }, column([7, 4, 4, 1])), [
    "givens.teams: not a member of the givens of a task with a table, which takes none",
  ]);
});

test("knock-out counts a match for each team that goes home, and the rounds", () => {
  const groups = [4, 4, 4, 4];
  const rounds = { ...out, of: "rounds" };
  assert.equal(answer(out, { teams: 37 }), 36);
  assert.equal(answer({ ...out, of: "games" }, { teams: 37 }), 36);
  assert.equal(answer(rounds, { teams: 37 }), 6);
  assert.equal(answer(out, { groups, on: 2 }), 31);
  assert.equal(answer(out, { groups, on: 2, third: true }), 32);
  assert.equal(answer(out, { groups: [3, 5], on: 1 }), 14);
  assert.equal(answer(out, { teams: 4, third: true }), 4);
  assert.equal(answer(out, { groups: [3, 3], on: 2, third: true }), 10);
  // The rounds played out, the odd team waiting: the matches of all of them are one fewer.
  for (let teams = 2; teams <= 70; teams++) {
    let [left, games, turns] = [teams, 0, 0];
    while (left > 1) {
      const pairs = Math.floor(left / 2);
      games += pairs;
      left -= pairs;
      turns++;
    }
    assert.equal(answer(out, { teams }), games);
    assert.equal(answer(rounds, { teams, third: false }), turns);
  }
});

test("knock-out refuses groups that send no one home, and what does not go together", () => {
  const rounds = { ...out, of: "rounds" };
  assert.deepEqual(refused(out, { groups: [4, 3], on: 3 }), [
    "givens.on: must be below 3, the teams of the smallest group, or the group sends no one home",
  ]);
  assert.deepEqual(refused(rounds, { groups: [4, 4], on: 2, third: true }), [
    "givens.groups: rounds counts those of the knock-out alone; leave groups out",
    "givens.third: rounds counts those of the knock-out alone; leave third out",
  ]);
  const third = (n: number) =>
    `givens.third: ${n} teams are in the knock-out, and a match for the third place needs 4`;
  assert.deepEqual(refused(out, { teams: 3, third: true }), [third(3)]);
  assert.deepEqual(refused(out, { groups: [4, 4], on: 1, third: true }), [third(2)]);
  assert.deepEqual(refused(out, { teams: 1001, on: 2, third: 1 }), [
    "givens.third: must be true or false",
    "givens.on: not a member of the givens of knock-out with no groups",
    "givens.teams: must be from 2 to 1000",
  ]);
  assert.deepEqual(refused(out, { groups: [2], on: 1 }), [
    "givens.groups: must hold at least 2",
    "givens.groups[0]: must be from 3 to 8",
  ]);
  assert.deepEqual(refused({ ...out, of: "teams" }, { teams: 8 }), [
    "question.of: must be one of games, rounds",
  ]);
  assert.deepEqual(refused(out, { teams: 8 }, column([7, 4, 4, 1])), [
    "scene: knock-out reads no table; the statement tells it all",
  ]);
  assert.deepEqual(refused(out), [
    'givens: knock-out with no table needs them, as {"teams": 37} or {"groups": [4, 4, 4, 4], "on": 2}',
  ]);
});

const place = (at: number, sure: boolean) => ({ ask: "points-for-place", place: at, sure });

test("points-for-place finds the points that make a place sure, or possible", () => {
  const four = { teams: 4, rule: "3-1-0" };
  assert.equal(answer(place(2, true), four), 7);
  assert.equal(answer(place(2, false), four), 3);
  assert.equal(answer(place(1, true), four), 9);
  assert.equal(answer(place(1, false), four), 5);
  assert.equal(answer(place(2, true), { teams: 5, rule: "2-1-0" }), 7);
  const task = {
    solver: "tournament",
    question: place(2, true),
    givens: four,
    options: numbers(4, 5, 6, 7, 9),
    key: 3,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});

test("points-for-place agrees with every table written out, and more points never lose a place", () => {
  for (const [rule, win] of [
    ["3-1-0", 3],
    ["2-1-0", 2],
  ] as const)
    for (const teams of [3, 4]) {
      const pairs: [number, number][] = [];
      for (let i = 0; i < teams; i++) for (let j = i + 1; j < teams; j++) pairs.push([i, j]);
      const tables = Array.from({ length: 3 ** pairs.length }, (_, t) => {
        const points: number[] = Array(teams).fill(0);
        pairs.forEach(([i, j], k) => {
          const game = Math.floor(t / 3 ** k) % 3;
          points[i]! += [win, 1, 0][game]!;
          points[j]! += [0, 1, win][game]!;
        });
        return points;
      });
      // Every team in turn, not the first alone.
      const holds = (points: number, at: number) =>
        tables.flatMap((t) =>
          t.flatMap((p, i) =>
            p === points ? [t.filter((q, j) => j !== i && q >= p).length < at] : [],
          ),
        );
      for (let at = 1; at < teams; at++)
        for (const sure of [true, false]) {
          const enough = Array.from({ length: win * (teams - 1) + 1 }, (_, p) => p).filter((p) => {
            const each = holds(p, at);
            return each.length > 0 && (sure ? each.every(Boolean) : each.some(Boolean));
          });
          assert.equal(answer(place(at, sure), { teams, rule }), enough[0]);
        }
    }
  for (const rule of ["3-1-0", "2-1-0"] as const)
    for (const teams of [3, 4, 5]) {
      const each = [...rivals(teams, rule)].sort(([a], [b]) => a - b).map(([, r]) => r);
      each.slice(1).forEach((r, i) => {
        assert.ok(r.most <= each[i]!.most && r.fewest <= each[i]!.fewest);
      });
    }
});

test("the questions told in words refuse givens and members out of their bounds", () => {
  assert.deepEqual(refused(place(4, true), { teams: 4, rule: "3-1-0" }), [
    "question.place: must be from 1 to 3",
  ]);
  assert.deepEqual(refused({ ask: "points-for-place" }, { teams: 6, rule: "1-½-0", draws: 1 }), [
    "givens.draws: not a member of the givens of points-for-place",
    "givens.teams: must be from 3 to 5",
    "givens.rule: must be one of 3-1-0, 2-1-0",
    "question.sure: must be true, the place is the team's in every table, or false, in some table",
  ]);
  assert.deepEqual(refused(total, { teams: 21, rule: "1-½-0", twice: 2 }), [
    "givens.teams: must be from 2 to 20",
    "givens.twice: must be true or false",
    "givens.rule: must be one of 3-1-0, 2-1-0",
  ]);
  assert.deepEqual(refused(total, { teams: 4, rule: "3-1-0", draws: 7 }), [
    "givens.draws: must be from 0 to 6",
  ]);
  assert.deepEqual(refused(total, { teams: 4, rule: "3-1-0" }), [
    "givens.draws: must be a whole number",
  ]);
  assert.deepEqual(refused(total), [
    'givens: total with no table needs them, as {"teams": 10, "rule": "3-1-0", "draws": 12}',
  ]);
  assert.deepEqual(refused(draws, { teams: 6, rule: "2-1-0", points: 30, draws: 1 }), [
    "givens.draws: not a member of the givens of draws-from-points",
    "givens.rule: with 2-1-0 every match gives 2 points, so the points of all do not tell the draws",
  ]);
  assert.deepEqual(refused(draws, { teams: 6, rule: "1-½-0" }), [
    "givens.rule: must be one of 3-1-0",
    "givens.points: must be a whole number",
  ]);
});

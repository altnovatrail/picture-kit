import assert from "node:assert/strict";
import { test } from "node:test";
import { checkTask } from "../src/solve/index.ts";
import type { KnowsGivens, KnowsSaid } from "../src/solve/knows.ts";
import { asker, lot, offers, rowOf, turns } from "./uses.ts";

const { found, left, refused } = asker("knows");
const has = (of: number | string) => ({ ask: "who-has", of });
const still = (of: number | string) => ({ ask: "cards-left", of });
/** says are sentences [by, knows] or [by, knows, of whom]. */
const says = (...said: [number, boolean, number?][]): KnowsSaid[] =>
  said.map(([by, knows, of]) => ({ by, knows, ...(of === undefined ? {} : { of }) }));
const two = { deal: 2, sees: [[1], [2]], about: "larger" } as const;
const upto = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const shape = (color: string, name: string) => ({ shape: name, color });
const grid = (...rows: object[][]) => ({
  kind: "grid",
  cells: rows.map((row) => row.map((thing) => ({ thing }))),
});
const board = grid(
  [shape("red", "star"), shape("red", "heart"), shape("blue", "star")],
  [shape("blue", "moon"), shape("blue", "heart"), shape("green", "moon")],
  [shape("green", "circle"), shape("yellow", "heart"), shape("yellow", "square")],
);
const chosen = { one: true, sees: ["color", "shape"], about: "all" } as const;

test("knows crosses out the cards with which the speaker would have known", () => {
  const cards = rowOf("1", "2", "3", "4", "5");
  const no = says([1, false]);
  assert.equal(found(still(1), { ...two, says: no }, cards), 3);
  assert.deepEqual(left(has(1), { ...two, says: no }, cards), [2, 3, 4]);
  const nos = says([1, false], [2, false]);
  assert.equal(found(has(2), { ...two, says: nos }, cards), 3);
  const seven = { ...two, things: upto(7), says: says([1, false], [2, false], [1, false]) };
  assert.equal(found(has(1), seven), 4);
  assert.equal(
    found(has(1), { ...seven, things: upto(3), says: nos }),
    "in no case can all of it be said",
  );
  const task = {
    solver: "knows",
    scene: cards,
    question: still(1),
    givens: { ...two, says: no },
    options: offers(1, 2, 3, 4, 5).options,
    key: 2,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});

test("knows finds two numbers from their sum and their product, and from being side by side", () => {
  const pair = {
    pair: { from: 1, to: 9 },
    sees: ["product", "sum"],
    about: "all",
    says: says([1, false], [2, false], [1, true]),
  };
  assert.equal(found(has("first"), pair), 1);
  assert.equal(found(has("second"), pair), 4);
  assert.equal(found(has("sum"), pair), 5);
  assert.equal(found(has("product"), pair), 4);
  const near = {
    pair: { from: 1, to: 12, apart: 1 },
    sees: [[1], [2]],
    about: "all",
    says: says([1, false], [2, true]),
  };
  assert.equal(found(still("second"), near), 4);
  assert.deepEqual(left(has("second"), near), [1, 2, 11, 12]);
  const other = { ...near, about: "larger" };
  assert.equal(found(still("second"), other), 4);
  // Who sees his own number knows it.
  assert.equal(found(still("first"), { ...near, about: "own", says: says([1, true]) }), 12);
});

test("knows finds the shape one is told the colour of and the other the form", () => {
  const talk = says([1, false], [1, false, 2], [2, true]);
  const givens = { ...chosen, says: talk };
  assert.deepEqual(found(has("chosen"), givens, board), shape("blue", "moon"));
  const sure = { ...chosen, says: talk.slice(0, 2) };
  assert.equal(found(still("chosen"), sure, board), 5);
  assert.equal(
    found(has("chosen"), sure, board),
    "5 things are left: red star, red heart, blue star, blue moon, blue heart",
  );
  const task = {
    solver: "knows",
    scene: board,
    question: has("chosen"),
    givens,
    options: [
      { thing: shape("blue", "star") },
      { thing: shape("blue", "moon") },
      { thing: shape("red", "star") },
      { undecided: true },
    ],
    key: 1,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});

test("knows deals hats, two of them alike, and reads words", () => {
  // Two red hats and a blue one: who sees two hats alike, or the blue one, in front of him.
  const hats = {
    deal: 2,
    things: ["red", "red", "blue"],
    sees: [[2], []],
    about: "own",
  };
  assert.equal(found(has(2), { ...hats, says: says([1, true]) }), "blue");
  assert.equal(found(has(2), { ...hats, says: says([1, false]) }), "red");
  assert.equal(found(still(1), { ...hats, says: says([1, false]) }), 2);
  const drawn = rowOf(shape("red", "star"), shape("red", "star"), shape("blue", "star"));
  const { things: _, ...seen } = hats;
  assert.deepEqual(found(has(2), { ...seen, says: says([1, true]) }, drawn), shape("blue", "star"));
});

test("knows proves nothing where two sentences said at once tell another thing than in turn", () => {
  // Green comes once, so "I do not know" takes the green heart out. Who sees blue is sure that the
  // other does not know as long as the heart may be green, and is not sure any more after that.
  const shapes = grid(
    [shape("blue", "star"), shape("blue", "heart"), shape("green", "heart")],
    [shape("red", "star"), shape("red", "moon"), shape("red", "circle")],
  );
  const sure = { ...chosen, says: says([1, false, 2]) };
  assert.equal(found(still("chosen"), sure, shapes), 3);
  const both = { ...chosen, says: says([1, false], [1, false, 2]) };
  assert.match(
    String(found(still("chosen"), both, shapes)),
    /^the sentences that one person says in a row leave other cases/,
  );
});

test("knows agrees with a plain count of what each can know", () => {
  const next = lot(23);
  for (let round = 0; round < 250; round++) {
    const people = 2 + next(2);
    const things = Array.from({ length: 3 + next(3) }, () => 1 + next(4));
    if (things.length < people) continue;
    const sees = upto(people).map(() => upto(people).filter(() => next(2) === 0));
    const about = next(2) ? "own" : "all";
    const said = says(
      ...Array.from({ length: 1 + next(4) }, (): [number, boolean, number?] => {
        const by = 1 + next(people);
        const of = 1 + next(people);
        return of !== by && next(3) === 0 ? [by, next(3) === 0, of] : [by, next(3) === 0];
      }),
    );
    // No one speaks twice in a row here, so that there is one way to hear it.
    if (said.some((s, i) => said[i - 1]?.by === s.by)) continue;
    const deals: number[][] = [];
    const deal = (held: number[]): void => {
      if (held.length === people) deals.push(held.map((i) => things[i]!));
      else things.forEach((_, i) => void (held.includes(i) || deal([...held, i])));
    };
    deal([]);
    const alike = (person: number, a: number[], b: number[]) =>
      sees[person - 1]!.every((place) => a[place - 1] === b[place - 1]);
    const knows = (cases: number[][], person: number, c: number[]) =>
      cases
        .filter((o) => alike(person, o, c))
        .every((o) =>
          about === "own" ? o[person - 1] === c[person - 1] : o.every((v, i) => v === c[i]),
        );
    let cases = deals;
    for (const s of said) {
      const before = cases;
      cases = before.filter((c) =>
        s.of === undefined
          ? knows(before, s.by, c) === s.knows
          : before
              .filter((o) => alike(s.by, o, c))
              .every((o) => knows(before, s.of!, o) === s.knows),
      );
    }
    const givens = { deal: people, things, sees, about, says: said };
    const label = JSON.stringify(givens);
    // Where all the things are alike, everybody knows all of it and nothing is asked.
    if (new Set(things).size === 1) continue;
    for (const of of upto(people)) {
      const values = [...new Set(cases.map((c) => c[of - 1]!))].sort((a, b) => a - b);
      if (values.length === 0)
        assert.equal(found(still(of), givens), "in no case can all of it be said", label);
      else assert.equal(found(still(of), givens), values.length, label);
      if (values.length === 1) assert.equal(found(has(of), givens), values[0], label);
      else assert.deepEqual(left(has(of), givens), values, label);
    }
  }
});

test("knows refuses what it does not read, each with its path", () => {
  const cards = { ...two, things: upto(5), says: says([1, false]) };
  const bad = (more: object, question: object = has(1), scene?: unknown) =>
    refused(question, { ...cards, ...more }, scene);
  const drawn = (things: object, more: object = {}) =>
    bad({ things: undefined, ...more }, has(1), things);
  assert.match(refused(has(1))[0]!, /^givens: must say what is hidden/);
  assert.match(
    bad({ pair: { from: 1, to: 9 } })[0]!,
    /^givens: must hold one of deal, one and pair/,
  );
  assert.deepEqual(bad({}, has(3)), ["question.of: must be from 1 to 2"]);
  assert.deepEqual(bad({ things: [1, 2] }), ["givens.things: must hold at least 3"]);
  assert.deepEqual(bad({ things: [1, 2, "three"] }), ["givens.things[2]: must be a whole number"]);
  assert.deepEqual(bad({ things: ["one", "two", 3] }), ["givens.things[2]: must be a text"]);
  assert.deepEqual(bad({ deal: 4, things: upto(12) }), [
    "givens.deal: 11880 ways to deal; knows tries at most 10000",
  ]);
  assert.deepEqual(bad({ deal: 4, things: upto(3) }), [
    "givens.deal: 4 people cannot share 3 things",
  ]);
  assert.deepEqual(bad({ sees: [[1]] }), ["givens.sees: must hold at least 2"]);
  assert.deepEqual(bad({ sees: [[1, 1], "sum"] }), [
    "givens.sees[0][1]: 1 stands twice",
    "givens.sees[1]: must be a list of places, as [1]",
  ]);
  assert.deepEqual(bad({ says: [{ by: 3, knows: 1, of: 3 }, 5] }), [
    "givens.says[0].by: must be from 1 to 2",
    "givens.says[0].knows: must be true or false",
    "givens.says[0].of: must be from 1 to 2",
    "givens.says[0].of: must be another person than by",
    'givens.says[1]: must be a sentence, as {"by": 1, "knows": false}',
  ]);
  assert.deepEqual(bad({ things: [1, 1, 2] }), [
    "givens.about: larger needs different numbers, and two of the things are alike",
  ]);
  assert.deepEqual(bad({ things: ["a", "b", "c"] }), [
    "givens.about: larger needs two numbers, a deal of two or a pair with apart",
  ]);
  assert.deepEqual(bad({ about: "sum" }), ["givens.about: must be one of larger, own, all"]);
  const row = rowOf("1", "2", "3");
  assert.deepEqual(bad({}, has(1), row), ["givens.things: the scene shows what is dealt"]);
  assert.deepEqual(drawn(rowOf("1", "2")), [
    "things: knows with deal reads 3 to 12 cards or shapes",
  ]);
  const pair = (value: unknown, more: object = {}, question: object = has("first")) =>
    bad({ deal: undefined, things: undefined, about: "all", pair: value, ...more }, question);
  assert.deepEqual(pair([1, 9]), ['givens.pair: must be two numbers, as {"from": 1, "to": 9}']);
  assert.deepEqual(pair({ from: 5, to: 5 }), ["givens.pair.to: must be above givens.pair.from, 5"]);
  assert.deepEqual(pair({ from: "5", to: 5 }), ["givens.pair.from: must be a whole number"]);
  assert.deepEqual(pair({ from: 1, to: 9, apart: 9 }), ["givens.pair.apart: must be from 1 to 8"]);
  assert.deepEqual(pair({ from: 1, to: 141 }), [
    "givens.pair: 10011 pairs; knows tries at most 10000",
  ]);
  const widest = { pair: { from: 1, to: 140 }, sees: ["product"], about: "all" };
  const pairs = upto(140).flatMap((a) => upto(a).map((b) => [a, b] as const));
  const times = (n: number) => pairs.filter(([a, b]) => a * b === n).length;
  const unsure = new Set(pairs.filter(([a, b]) => times(a * b) > 1).map(([a, b]) => a + b));
  assert.equal(found(still("sum"), { ...widest, says: says([1, false]) }), unsure.size);
  const wide = { from: 1, to: 9 };
  assert.deepEqual(pair(wide, {}, has("chosen")), [
    "question.of: must be one of first, second, sum, product",
  ]);
  assert.deepEqual(pair(wide, { about: "larger" }), [
    "givens.about: larger needs two numbers, a deal of two or a pair with apart",
  ]);
  assert.deepEqual(pair(wide, { things: upto(4) }), [
    "givens.things: are what is dealt, and go with givens.deal alone",
  ]);
  assert.deepEqual(pair(wide, { about: "own", sees: [[1], [2], "sum"] }), [
    "givens.about: own needs a thing of each person's own",
  ]);
  assert.deepEqual(
    pair(wide, { sees: ["color"] })[0],
    'givens.sees[0]: must be a list of places, as [1] or "sum" or "product"',
  );
  const spoken = says([1, false]);
  const one = (scene?: unknown, more: object = {}) =>
    refused(has("chosen"), { ...chosen, says: spoken, ...more }, scene);
  assert.deepEqual(one(), [
    "scene: knows with one reads the shapes of a line or a grid, and the task has none",
  ]);
  assert.deepEqual(one(rowOf("1", "2", "3", "4")), [
    "givens.one: one coloured shape is chosen, and the scene shows numbers",
  ]);
  assert.deepEqual(one(board, { one: false }), ["givens.one: must be true"]);
  assert.deepEqual(one(board, { sees: [[1], "shape"] }), [
    'givens.sees[0]: must be "color" or "shape"',
  ]);
  assert.deepEqual(one(board, { about: "own" }), [
    "givens.about: own needs a thing of each person's own",
  ]);
  const twice = grid([
    shape("red", "star"),
    shape("red", "star"),
    shape("red", "heart"),
    shape("blue", "moon"),
  ]);
  assert.deepEqual(one(twice), ["cells[0][1]: shows red star as cells[0][0] does"]);
  assert.deepEqual(
    refused(has("first"), { pair: wide, sees: ["sum"], about: "all", says: spoken }, row),
    ["scene: the statement tells the numbers of a pair, and no scene does"],
  );
  const wrong: KnowsGivens = { ...chosen, sees: ["shape"], says: spoken };
  assert.deepEqual(refused({ ask: "who-has" }, wrong, board), [
    "question.of: must be one of chosen",
  ]);
});

test("knows refuses a sentence said twice in one breath, and what is known with none", () => {
  const cards = rowOf("1", "2", "3", "4", "5");
  const no = says([1, false], [1, false, 2], [1, false]);
  assert.deepEqual(refused(still(1), { ...two, says: no }, cards), [
    "givens.says[2]: tells what givens.says[0] tells already",
  ]);
  // Said again after another has spoken, it tells more.
  const again = says([1, false], [2, false], [1, false]);
  assert.equal(found(has(1), { ...two, things: upto(7), says: again }), 4);
  const pair = { pair: { from: 1, to: 2, apart: 1 }, sees: ["sum", [1]], about: "own" };
  const known = ["question.of: is the same in every case, before anybody speaks"];
  const said = says([1, false]);
  assert.deepEqual(refused(has("sum"), { ...pair, says: said }), known);
  assert.deepEqual(refused(still("product"), { ...pair, says: said }), known);
  const alike = { deal: 2, things: ["red", "red", "red"], sees: [[1], [2]], about: "own" };
  assert.deepEqual(refused(has(1), { ...alike, says: says([1, true]) }), known);
});

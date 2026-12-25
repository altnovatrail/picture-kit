import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { prove } from "../src/solve/index.ts";

const ask = (scene: unknown, question: unknown, givens?: unknown) =>
  prove("groups", scene, question, givens);
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = ask(scene, question, givens);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    ask(scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const scene = (...groups: unknown[]) => ({ kind: "groups", groups });
const box = (label: string | undefined, count: number, thing: unknown = "food.cookie") => ({
  holder: "box",
  items: [{ thing, count }],
  ...(label === undefined ? {} : { label }),
});
const fence = { holder: "fence", items: [], label: "Quiz" };
const card = (text: string) => ({ card: text });
const part = (thing: unknown, count: number) => ({ thing, count });
const none = "no whole numbers of the kinds, at least 1 of each, keep the totals and every fact";

const like = (of: unknown, all: number, heads?: number) => ({
  ask: "kinds-by-fact",
  of,
  "parts-in-all": all,
  ...(heads === undefined ? {} : { heads }),
});
const plates = scene(box("A", 3), box("B", 5));
const quiz = scene(fence);
const quizParts = [part(card("yes"), 4), part(card("no"), -2), part(card("0"), 0)];
const asMany = (of: unknown, than: unknown) => ({ of, than, more: 0 });

test("kinds-by-fact tells the number of one holder's kind, reading every holder and its label", () => {
  const more = { facts: [{ of: "A", than: "B", more: 6 }] };
  assert.deepEqual(ask(plates, like("A", 50), more), {
    proved: true,
    answer: { number: 10 },
    reads: ["groups[0].items[0]", "groups[1].items[0]", "groups[0].label", "groups[1].label"],
  });
  assert.deepEqual(answer(plates, like(1, 50, 14), more), { number: 4 });
  const twice = { facts: [{ of: "A", than: "B", times: 2 }] };
  assert.deepEqual(answer(plates, like("B", 55), twice), { number: 5 });
  assert.equal(answer(plates, like("B", 56), twice), none);
  const three = scene(box("A", 2), box("B", 3), box("C", 6));
  const told = { facts: [{ of: "C", count: 2 }, asMany("A", "B")] };
  assert.deepEqual(answer(three, like("A", 32), told), { number: 4 });
});

test("kinds-by-fact counts what a fence hides, a kind of 0 parts and one in sight too", () => {
  const facts = [asMany(card("0"), card("no"))];
  assert.deepEqual(ask(quiz, like(card("yes"), 70, 25), { parts: quizParts, facts }), {
    proved: true,
    answer: { number: 19 },
    reads: ["groups[0].holder"],
  });
  const prices = [part(card("4"), 4), part(card("6"), 6), part(card("10"), 10)];
  const tickets = { parts: prices, facts: [asMany(card("4"), card("6"))] };
  assert.deepEqual(answer(quiz, like(card("4"), 450, 60), tickets), { number: 15 });
  // Medals in sight, some of them on each of two plates, take 1 point away each.
  const seen = scene(box("M", 2, "toy.medal"), box("N", 1, "toy.medal"), fence);
  const parts = [part("toy.medal", -1), part(card("4"), 4), part(card("6"), 6)];
  const tied = { parts, facts: [{ of: card("6"), than: "toy.medal", times: 2 }] };
  assert.deepEqual(ask(seen, like(card("4"), 53), tied), {
    proved: true,
    answer: { number: 5 },
    reads: ["groups[0].items[0]", "groups[1].items[0]", "groups[2].holder"],
  });
});

test("kinds-by-fact cannot be told when two numbers keep every fact, and stops at its bound", () => {
  const three = scene(box("A", 1), box("B", 2), box("C", 3));
  const proof = ask(three, like("A", 14), { facts: [{ of: "B", than: "A", more: 1 }] });
  assert.equal(
    !proof.proved && proof.why,
    "the totals and the facts leave the number of groups like A open: 1, 2, 3",
  );
  assert.deepEqual(
    !proof.proved && proof.candidates,
    [1, 2, 3].map((number) => ({ number })),
  );
  const letters = ["a", "b", "c", "d"].map(card);
  const even = {
    parts: letters.map((l) => part(l, 2)),
    facts: [{ of: card("a"), than: card("b"), more: 1 }],
  };
  assert.equal(answer(quiz, like(card("c"), 9999), even), "the search stopped after 5000000 tries");
  assert.equal(answer(quiz, like(card("c"), 99), even), none);
  // Facts that contradict one another leave no numbers.
  const facts = [{ of: "A", than: "B", more: 1 }, asMany("A", "B")];
  assert.equal(answer(plates, like("A", 50), { facts }), none);
});

test("kinds-by-fact agrees with trying every number of every kind", () => {
  let state = 7;
  const roll = (n: number) => {
    state = (state * 48271) % 2147483647;
    return state % n;
  };
  const letters = ["a", "b", "c", "d"];
  const seen = { one: 0, several: 0, none: 0 };
  for (let k = 0; k < 1500; k++) {
    const size = 2 + roll(3);
    const names = letters.slice(0, size);
    const inSight = roll(3) === 0 ? 1 + roll(3) : undefined;
    const withHeads = roll(2) === 0;
    const parts = names.map((_, i) =>
      withHeads || (i === size - 1 && inSight !== undefined) ? roll(8) - 2 : 1 + roll(6),
    );
    const real = names.map((_, i) =>
      i === size - 1 && inSight !== undefined ? inSight : 1 + roll(6),
    );
    const pick = () => roll(size);
    const facts = Array.from({ length: 1 + roll(2) }, () => {
      const [of, than] = [pick(), pick()];
      const by = roll(3);
      if (of === than || by === 0) return { of, count: real[of]! + (roll(8) === 0 ? 1 : 0) };
      return by === 1 && real[of]! >= real[than]!
        ? { of, than, more: real[of]! - real[than]! }
        : { of, than, times: 2 };
    });
    const all = parts.reduce((sum, p, i) => sum + p * real[i]!, 0);
    const heads = withHeads ? real.reduce((a, b) => a + b, 0) : undefined;
    if (all < 1 || parts.every((p) => p <= 0)) continue;
    if (facts.some((f) => "count" in f && f.of === 0)) continue;
    const top = heads ?? all + 20;
    const fit = new Set<number>();
    const numbers: number[] = [];
    const go = (i: number, room: number) => {
      if (i === size) {
        const ok =
          names.reduce((sum, _, j) => sum + parts[j]! * numbers[j]!, 0) === all &&
          (heads === undefined || numbers.reduce((a, b) => a + b, 0) === heads) &&
          facts.every((f) =>
            "count" in f
              ? numbers[f.of] === f.count
              : "more" in f
                ? numbers[f.of] === numbers[f.than]! + f.more!
                : numbers[f.of] === 2 * numbers[f.than]!,
          );
        if (ok) fit.add(numbers[0]!);
        return;
      }
      const only = i === size - 1 ? inSight : undefined;
      const by = heads === undefined ? parts[i]! : 1;
      for (let n = only ?? 1; n <= (only ?? Math.floor(room / by)); n++) {
        numbers[i] = n;
        go(i + 1, room - (only === undefined ? n * by : 0));
      }
    };
    go(0, top);
    const things = names.map(card);
    const groups = inSight === undefined ? [fence] : [box("S", inSight, things[size - 1]), fence];
    const proof = ask(scene(...groups), like(things[0], all, heads), {
      parts: names.map((_, i) => part(things[i], parts[i]!)),
      facts: facts.map((f) =>
        "count" in f
          ? { of: things[f.of], count: f.count }
          : { ...f, of: things[f.of], than: things[f.than] },
      ),
    });
    const numbersFit = [...fit].sort((a, b) => a - b);
    seen[numbersFit.length === 0 ? "none" : numbersFit.length === 1 ? "one" : "several"]++;
    assert.deepEqual(
      proof.proved ? [proof.answer] : proof.candidates,
      numbersFit.slice(0, 10).map((number) => ({ number })),
      JSON.stringify({ parts, real, facts, heads, inSight }),
    );
  }
  assert.ok(Math.min(...Object.values(seen)) >= 30, JSON.stringify(seen));
});

test("kinds-by-fact refuses a scene, kinds and facts it cannot read", () => {
  const facts = [{ of: "A", than: "B", more: 6 }];
  assert.deepEqual(refused(undefined, like("A", 0, 1), { facts }), [
    "question.parts-in-all: must be from 1 to 10000",
    "question.heads: must be from 2 to 10000",
    "scene: kinds-by-fact reads a scene of groups, and the task has none",
  ]);
  assert.deepEqual(refused(plates, like("A", 50)), [
    'givens: must be an object with facts, as {"facts": [{"of": "A", "than": "B", "more": 6}]}',
  ]);
  assert.deepEqual(refused(plates, like("A", 50), { facts: [], moves: [] }), [
    "givens.moves: not a member of the givens of kinds-by-fact",
    "givens.facts: must hold at least 1",
  ]);
  const wrong = [
    { of: "A", than: "B" },
    { of: "A", count: 0, than: "B" },
    { of: "A", than: "B", times: 1 },
  ];
  assert.deepEqual(refused(plates, like("A", 50), { facts: wrong }), [
    'givens.facts[0]: must be a fact, as {"of": "A", "than": "B", "more": 6}, {"of": "A", "than": "B", "times": 2} or {"of": "A", "count": 6}',
    "givens.facts[1].than: not a member of a fact",
    "givens.facts[1].count: must be from 1 to 10000",
    "givens.facts[2].times: must be from 2 to 9",
  ]);
  assert.deepEqual(refused(plates, like("C", 50), { facts: [asMany("A", 0), asMany("A", "D")] }), [
    "question.of: none of groups is labelled C",
    "givens.facts[0].than: is the same kind as givens.facts[0].of",
    "givens.facts[1].than: none of groups is labelled D",
  ]);
  assert.deepEqual(refused(plates, like("A", 50), { facts: [{ of: 0, count: 5 }] }), [
    "givens.facts[0]: tells the number that the question asks",
  ]);
  assert.deepEqual(refused(plates, like("A", 50), { facts, parts: quizParts }), [
    "givens.parts: with no fence the kinds are the holders, each worth the things it shows",
  ]);
  assert.deepEqual(refused(scene(box("A", 3), box(undefined, 5)), like("A", 50), { facts }), [
    "question.ask: kinds-by-fact names a group by its label, and groups[1] has none",
  ]);
  const four = scene(...["A", "B", "C", "D"].map((l, i) => box(l, i + 1)));
  assert.deepEqual(refused(four, like("A", 50), { facts }), [
    "question.ask: kinds-by-fact reads two or three holders, one of each kind",
  ]);
  assert.deepEqual(
    refused(scene(fence, { ...fence, label: "B" }), like(card("yes"), 70, 25), {
      parts: quizParts,
      facts: [asMany(card("0"), card("no"))],
    }),
    ["question.ask: kinds-by-fact counts the things behind one fence, and the scene has 2"],
  );
});

test("kinds-by-fact refuses parts that leave the kinds or their numbers unclear", () => {
  const facts = [asMany(card("0"), card("no"))];
  const with_ = (parts: unknown, q: unknown = like(card("yes"), 70, 25), s: unknown = quiz) =>
    refused(s, q, { parts, facts });
  assert.deepEqual(with_(undefined), ["givens.parts: must be a list"]);
  assert.deepEqual(with_(["yes", part(card("no"), -1001), quizParts[2]]), [
    'givens.parts[0]: must be a thing and its parts, as {"thing": "animal.duck", "count": 2}',
    "givens.parts[1].count: must be from -1000 to 10000",
  ]);
  assert.deepEqual(with_([...quizParts, part(card("no"), 3)]), [
    'givens.parts[3].thing: the parts of cards "no" are given already',
  ]);
  assert.deepEqual(with_(quizParts, like(card("yes"), 70)), [
    'givens.parts[1].count: cards "no" add nothing to the parts, so without question.heads there could be any number of them',
    'givens.parts[2].count: cards "0" add nothing to the parts, so without question.heads there could be any number of them',
  ]);
  assert.deepEqual(with_(quizParts.map((p) => ({ ...p, count: 0 }))), [
    "givens.parts: no thing has parts above 0, so they make no total",
  ]);
  assert.deepEqual(with_(quizParts, like("fruit.pear", 70, 25)), [
    "question.of: givens.parts names no pears",
  ]);
  assert.deepEqual(with_(quizParts, like("no.such", 70, 25)), [
    'question.of: "no.such" is not an object of the list',
  ]);
  const seen = scene(box("S", 2, card("yes")), fence);
  assert.deepEqual(with_(quizParts, like(card("yes"), 70, 25), seen), [
    'question.of: cards "yes" stand in sight, and kinds-by-fact counts those behind the fence',
  ]);
  assert.deepEqual(with_(quizParts, undefined, scene(box("S", 2), fence)), [
    "givens.parts: does not say how many parts biscuits have",
  ]);
});

const books = scene({ items: [{ thing: "thing.notebook", count: 6 }], rows: 2 });
const robots = scene({ items: [{ thing: "toy.robot", count: 3 }] });
const worth = (want: string, more: object = {}) => ({ ask: "worth-of", want, ...more });

test("worth-of finds what one is worth, and then a worth, a count, a rest or the hours", () => {
  assert.deepEqual(ask(books, worth("worth"), { worth: 240, count: 9 }), {
    proved: true,
    answer: { number: 360 },
    reads: ["groups[0].items[0]"],
  });
  assert.deepEqual(answer(books, worth("count"), { worth: 240, sum: 480 }), { number: 12 });
  const down = worth("count", { round: "down" });
  assert.deepEqual(answer(books, down, { worth: 240, sum: 500 }), { number: 12 });
  assert.deepEqual(answer(books, down, { worth: 240, sum: 39 }), { number: 0 });
  assert.deepEqual(answer(books, worth("left"), { worth: 240, sum: 500 }), { number: 20 });
  const hours = { worth: 1440, for: 4 };
  assert.deepEqual(answer(robots, worth("worth"), { ...hours, count: 5, during: 7 }), {
    number: 4200,
  });
  assert.deepEqual(answer(robots, worth("during"), { ...hours, count: 6, sum: 3600 }), {
    number: 5,
  });
  assert.deepEqual(answer(robots, worth("count"), { ...hours, during: 7, sum: 4200 }), {
    number: 5,
  });
  // The whole range: one thing worth 10 000, and a thousand things worth 10 each.
  assert.deepEqual(answer(books, worth("worth"), { worth: 60, count: 1000 }), { number: 10000 });
  const two = scene(box("A", 4), box("B", 2, "fruit.pear"));
  assert.deepEqual(ask(two, worth("worth", { of: "food.cookie" }), { worth: 20, count: 1 }), {
    proved: true,
    answer: { number: 5 },
    reads: ["groups[0].items[0]", "groups[1].items[0]"],
  });
  assert.deepEqual(answer(two, worth("worth", { in: "B" }), { worth: 20, count: 3 }), {
    number: 30,
  });
});

test("worth-of agrees with counting coin by coin", () => {
  for (let one = 1; one <= 12; one++)
    for (let sum = 1; sum <= 60; sum++) {
      let bought = 0;
      while ((bought + 1) * one <= sum) bought++;
      const givens = { worth: 6 * one, sum };
      const exact = bought * one === sum;
      assert.deepEqual(answer(books, worth("count", { round: "down" }), givens), {
        number: bought,
      });
      if (exact) assert.deepEqual(answer(books, worth("count"), givens), { number: bought });
      else refused(books, worth("count"), givens);
      if (exact || bought === 0) refused(books, worth("left"), givens);
      else assert.deepEqual(answer(books, worth("left"), givens), { number: sum - bought * one });
    }
});

test("worth-of refuses other givens, and a worth or an answer that is not whole", () => {
  assert.deepEqual(refused(books, worth("price"), { worth: 1 }), [
    "question.want: must be one of worth, count, left, during",
  ]);
  assert.deepEqual(refused(books, worth("worth")), [
    'givens: must be an object with worth, as {"worth": 240, "count": 9}',
  ]);
  assert.deepEqual(
    refused(books, worth("left", { round: "down" }), { worth: 0, sum: 1, for: 2, moves: [] }),
    [
      "question.round: goes with want count, not left",
      "givens.for: not a member of the givens of worth-of with want left",
      "givens.moves: not a member of the givens of worth-of with want left",
      "givens.worth: must be from 1 to 10000",
    ],
  );
  assert.deepEqual(refused(books, worth("count", { round: "up" }), { worth: 6, count: 2 }), [
    'question.round: must be "down", or left out',
    "givens.count: not a member of the givens of worth-of with want count",
    "givens.sum: must be a whole number",
  ]);
  assert.deepEqual(refused(books, worth("worth"), { worth: 240, count: 1001, for: 101 }), [
    "givens.count: must be from 1 to 1000",
    "givens.for: must be from 1 to 100",
    "givens: give both for and during, or neither",
  ]);
  const why = (s: unknown, q: object, givens: object) => refused(s, q, givens)[0];
  assert.equal(
    why(books, worth("worth"), { worth: 250, count: 9 }),
    "givens.worth: 250 shared by 6 things is no whole number",
  );
  assert.equal(
    why(robots, worth("worth"), { worth: 1443, for: 4, count: 5, during: 7 }),
    "givens.worth: 1443 shared by 3 things and by 4 is no whole number",
  );
  assert.equal(
    why(books, worth("worth"), { worth: 240, count: 251 }),
    "givens.count: the answer would be 10040, more than 10000",
  );
  assert.equal(
    why(books, worth("count"), { worth: 240, sum: 500 }),
    "givens.sum: 500 is no whole number of times 40",
  );
  assert.equal(
    why(robots, worth("during"), { worth: 1440, for: 4, count: 6, sum: 3601 }),
    "givens.sum: 3601 is no whole number of times 720",
  );
  assert.equal(
    why(books, worth("left"), { worth: 240, sum: 480 }),
    "givens.sum: 480 buys 12 exactly, and nothing is left",
  );
  assert.equal(
    why(books, worth("left"), { worth: 240, sum: 39 }),
    "givens.sum: 39 buys none, for one is worth 40",
  );
  const two = scene(box("A", 4), box("B", 2, "fruit.pear"));
  assert.equal(
    why(two, worth("worth", { of: "fruit.pear", in: "A" }), { worth: 6, count: 1 }),
    "question: the selection holds nothing, so nothing has a worth",
  );
  assert.match(why(quiz, worth("worth"), { worth: 6, count: 1 })!, /a fence hides/);
  assert.match(why(undefined, worth("worth"), { worth: 6, count: 1 })!, /the task has none/);
});

test("groups counts many holders like the one drawn before their things are shared", () => {
  const tray = scene({ holder: "box", items: [{ thing: "food.cookie", count: 24 }], rows: 4 });
  const boxes = { ask: "how-many-groups", size: 90, groups: 30 };
  assert.deepEqual(answer(tray, boxes), { number: 8 });
  assert.deepEqual(answer(tray, { ...boxes, groups: 31, round: "up" }), { number: 9 });
  assert.deepEqual(answer(tray, { ...boxes, groups: 31, round: "down" }), { number: 8 });
  assert.deepEqual(answer(tray, { ask: "in-each", into: 80, groups: 30 }), { number: 9 });
  const left = { ask: "shared-left", among: 90, groups: 31 };
  assert.deepEqual(answer(tray, left), { number: 24 });
  assert.deepEqual(answer(tray, { ...left, missing: true }), { number: 66 });
  const [one, two] = [scene(box("A", 1)), scene(box("A", 3), box("B", 4))];
  assert.deepEqual(answer(one, { ask: "in-each", into: 100, groups: 10000 }), { number: 100 });
  assert.deepEqual(answer(two, { ask: "in-each", into: 5, groups: 10, in: "B" }), { number: 8 });
  assert.deepEqual(refused(two, { ask: "in-each", into: 5, groups: 10 }), [
    "question.in: in-each with groups reads one holder; name it",
  ]);
  assert.deepEqual(refused(tray, { ...boxes, groups: 417 }), [
    "question.groups: 417 groups of 24 make more than 10000",
  ]);
  assert.deepEqual(refused(tray, { ...boxes, groups: 31 }), [
    "question.ask: 744 things do not share equally by 90; some are left over",
  ]);
  assert.deepEqual(refused(tray, { ...left, groups: 1 }), [
    "question.groups: must be from 2 to 10000",
  ]);
  const moves = [{ from: "A", to: "B", count: 1 }];
  assert.deepEqual(refused(two, { ask: "in-each", into: 5, groups: 10, in: "B" }, { moves }), [
    "question.groups: the groups are like the holder drawn, so it takes no moves",
  ]);
  assert.deepEqual(refused(tray, { ask: "double", groups: 3 }), [
    "question.groups: not a member of a question double",
  ]);
});

const before = (of: string | number) => ({ ask: "before-moves", of });
const double = (from: string | number, to: string | number) => ({ from, to, double: true });
const gifts = (...moves: object[]) => ({ moves });

test("before-moves undoes the gifts from the last, reading every group and its label", () => {
  const two = scene(box("Ada", 16), box("Ben", 16));
  const back = gifts(double("Ada", "Ben"), double("Ben", "Ada"));
  assert.deepEqual(ask(two, before("Ada"), back), {
    proved: true,
    answer: { number: 20 },
    reads: ["groups[0].items[0]", "groups[1].items[0]", "groups[0].label", "groups[1].label"],
  });
  assert.deepEqual(answer(two, before(1), back), { number: 12 });
  const three = scene(box("Ada", 16), box("Ben", 12), box("Cy", 10));
  const [a, b, c] = ["Ada", "Ben", "Cy"];
  const six = gifts(
    double(a, b),
    double(a, c),
    double(b, a),
    double(b, c),
    double(c, a),
    double(c, b),
  );
  assert.deepEqual(
    [a, b, c].map((who) => answer(three, before(who), six)),
    [{ number: 21 }, { number: 11 }, { number: 6 }],
  );
  const twelve = scene(box("Ada", 12), box("Ben", 12), box("Cy", 12));
  assert.deepEqual(answer(twelve, before(0), gifts(double(0, 1), double(1, 2))), { number: 21 });
  const told = gifts({ from: "Ada", to: "Ben", count: 12 }, { from: "Ben", to: "Ada", count: 5 });
  const packs = { items: [{ thing: "food.cookie", count: 26, packs: true }], label: "Ben" };
  assert.deepEqual(answer(scene(box("Ada", 20), packs), before("Ada"), told), {
    number: 27,
  });
});

test("before-moves is what the gifts told forwards lead from", () => {
  let state = 3;
  const roll = (n: number) => {
    state = (state * 48271) % 2147483647;
    return state % n;
  };
  let whole = 0;
  for (let k = 0; k < 2000; k++) {
    const start = Array.from({ length: 2 + roll(2) }, () => roll(20));
    const held = [...start];
    const moves: object[] = [];
    for (let m = 1 + roll(6); m > 0; m--) {
      const from = roll(held.length);
      const to = (from + 1 + roll(held.length - 1)) % held.length;
      const count = roll(2) === 0 ? held[to]! : 1 + roll(5);
      if (count === 0 || count > held[from]!) continue;
      moves.push(count === held[to] ? double(from, to) : { from, to, count });
      held[from]! -= count;
      held[to]! += count;
    }
    if (moves.length === 0 || held.some((n) => n < 1 || n > 24)) continue;
    whole++;
    const s = scene(...held.map((n, i) => box("ABC"[i], n)));
    start.forEach((n, i) => {
      assert.deepEqual(answer(s, before(i), gifts(...moves)), { number: n });
    });
  }
  assert.ok(whole >= 200, `${whole}`);
});

test("before-moves refuses a scene it cannot undo and a gift that cannot have ended so", () => {
  const two = scene(box("Ada", 16), box("Ben", 7));
  const why = (s: unknown, givens: unknown, of: string | number = 0) =>
    refused(s, before(of), givens);
  assert.deepEqual(why(two, gifts(double("Ada", "Ben"))), [
    "givens.moves[0].double: groups[1] holds 7 after this move, and nothing doubled makes that",
  ]);
  const all = { from: "Ada", to: "Ben", count: 7 };
  assert.deepEqual(why(two, gifts(double("Ada", "Ben"), all)), [
    "givens.moves[0].double: groups[1] holds 0 after this move, and nothing doubled makes that",
  ]);
  assert.deepEqual(why(two, gifts({ ...all, count: 8 })), [
    "givens.moves[0].count: groups[1] holds 7 after this move, fewer than 8",
  ]);
  assert.deepEqual(answer(two, before("Ada"), gifts(all)), { number: 23 });
  assert.deepEqual(why(two, gifts(all), "Cy"), ["question.of: none of groups is labelled Cy"]);
  assert.deepEqual(why(two, undefined), [
    'givens: must be an object with moves, as {"moves": [{"from": "A", "to": "B", "double": true}]}',
  ]);
  assert.deepEqual(why(two, { moves: [], parts: [] }), [
    "givens.parts: not a member of the givens of before-moves",
    "givens.moves: must hold at least 1",
  ]);
  const wrong = [
    "Ada",
    { from: "Ada", to: "Ada", count: 1 },
    { from: "Ada", to: "Ben", count: 0, double: false },
    { from: "Ada", to: "Ben", count: 2, thing: "food.cookie" },
  ];
  assert.deepEqual(why(two, gifts(...(wrong as object[]))), [
    'givens.moves[0]: must be a move, as {"from": "A", "to": "B", "count": 2}',
    "givens.moves[1].to: is the same group as givens.moves[1].from",
    "givens.moves[2]: give exactly one of count and double",
    "givens.moves[2].count: must be from 1 to 10000",
    "givens.moves[2].double: must be true, or left out",
    "givens.moves[3].thing: not a member of a move of before-moves",
  ]);
  assert.deepEqual(why(scene(box("A", 2), box("B", 2, "fruit.pear")), gifts(double(0, 1))), [
    "question.ask: before-moves reads groups of one kind of thing, and the scene has biscuits and pears",
  ]);
  assert.deepEqual(why(scene(box("A", 2), box(undefined, 2)), gifts(double(0, 1))), [
    "question.ask: before-moves names a group by its label, and groups[1] has none",
  ]);
  assert.match(why(scene(box("A", 2), fence), gifts(double(0, 1)))[0]!, /a fence hides/);
  assert.deepEqual(why(undefined, gifts(double(0, 1))), [
    "scene: before-moves reads a scene of groups, and the task has none",
  ]);
});

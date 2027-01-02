import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { type SignsScene, signs, wordsOf, wordsRu } from "../src/kinds/signs.ts";
import { Tongue } from "../src/lang.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { prove } from "../src/solve/index.ts";
import { drawnWords } from "./uses.ts";

const list = (...says: unknown[]): Obj => ({
  kind: "signs",
  look: "list",
  rule: "knights-liars",
  items: says.map((said, i) => ({ label: String(i + 1), says: said })),
});
const four = list({ liars: 1 }, { liars: 2 }, { liars: 3 }, { is: "liar", of: "1" });
const checked = (scene: Obj) => {
  const problems: string[] = [];
  signs.check(scene, problems);
  return problems;
};
const answer = (scene: Obj, question: object, givens?: object) => {
  const proof = prove("signs", scene, question, givens);
  return proof.proved ? proof.answer : proof.candidates;
};

test("a list draws a sheet with each sentence after its number, the same on a phone", () => {
  const wide = render(four, noto);
  const narrow = render(four, noto, { sheet: "narrow" });
  assert.equal(narrow.svg, wide.svg);
  assert.ok(narrow.width <= 424);
  const words = drawnWords(wide.svg);
  assert.equal(words[0], "Each sentence is true or false.");
  assert.deepEqual(
    words.filter((w) => /^\d+\.$/.test(w)),
    ["1.", "2.", "3.", "4."],
  );
  assert.equal(
    words.slice(1).join(" "),
    "1. Exactly 1 of these sentences is false. 2. Exactly 2 of these sentences are false. 3. Exactly 3 of these sentences are false. 4. Sentence 1 is false.",
  );
  assert.equal(wide.svg.split('class="item"').length - 1, 4);
  assert.equal(wide.svg.split('class="sheet"').length - 1, 1);
  assert.equal(
    wide.alt,
    'A sheet of paper with 4 sentences one under another, numbered 1 to 4. Each sentence is true or false. Sentence 1: "Exactly 1 of these sentences is false." Sentence 2: "Exactly 2 of these sentences are false." Sentence 3: "Exactly 3 of these sentences are false." Sentence 4: "Sentence 1 is false."',
  );
  const ru = render(four, noto, { lang: "ru" });
  assert.equal(drawnWords(ru.svg)[0], "Каждое предложение верно или неверно.");
  assert.equal(
    ru.alt,
    "На листе бумаги одно под другим 4 предложения с номерами от 1 до 4. Каждое предложение верно или неверно. Предложение 1: «Ровно 1 из этих предложений неверно». Предложение 2: «Ровно 2 из этих предложений неверны». Предложение 3: «Ровно 3 из этих предложений неверны». Предложение 4: «Предложение 1 неверно».",
  );
  // The longest list, with the longest sentences, keeps every line inside its sheet.
  const least = { liars: 11, least: true };
  const long = list(
    ...Array.from({ length: 12 }, (_, i) => ({ or: [{ is: "knight", of: i ? "1" : "2" }, least] })),
  );
  assert.deepEqual(checked(long), []);
  for (const lang of ["en", "ru"] as const) {
    const { svg, width, height } = render(long, noto, { lang });
    assert.ok(width <= 424);
    const ys = [...svg.matchAll(/<text x="[\d.]+" y="([\d.]+)"/g)].map((m) => Number(m[1]));
    assert.ok(Math.max(...ys) < height - 12);
  }
});

test("a list words its sentences in English and in Russian", () => {
  const s = four as unknown as SignsScene;
  const ru = new Tongue("ru");
  const and = (...two: object[]) => ({ and: two });
  const or = (...two: object[]) => ({ or: two });
  const is = (what: "knight" | "liar", of: string) => ({ is: what, of });
  const cases: [object, string, string][] = [
    [
      { knights: 2, least: true },
      "At least 2 of these sentences are true.",
      "Хотя бы 2 из этих предложений верны.",
    ],
    [
      { liars: 1, least: true },
      "At least 1 of these sentences is false.",
      "Хотя бы 1 из этих предложений неверно.",
    ],
    [{ knights: 1 }, "Exactly 1 of these sentences is true.", "Ровно 1 из этих предложений верно."],
    [{ liars: 0 }, "None of these sentences is false.", "Среди этих предложений нет неверных."],
    [{ knights: 0 }, "None of these sentences is true.", "Среди этих предложений нет верных."],
    [is("knight", "2"), "Sentence 2 is true.", "Предложение 2 верно."],
    [
      and(is("liar", "1"), is("liar", "2")),
      "Sentences 1 and 2 are false.",
      "Предложения 1 и 2 неверны.",
    ],
    [
      or(is("knight", "1"), is("knight", "2")),
      "Sentence 1 or sentence 2 is true.",
      "Предложение 1 или предложение 2 верно.",
    ],
    [
      and(is("knight", "3"), is("liar", "4")),
      "Sentence 3 is true, and sentence 4 is false.",
      "Предложение 3 верно, и предложение 4 неверно.",
    ],
    [
      or({ liars: 2 }, is("knight", "4")),
      "Exactly 2 of these sentences are false, or sentence 4 is true.",
      "Ровно 2 из этих предложений неверны, или предложение 4 верно.",
    ],
  ];
  for (const [says, en, russian] of cases) {
    assert.equal(wordsOf(s, says as never), en);
    assert.equal(wordsRu(s, says as never, ru), russian);
  }
});

test("a list answers as knights and liars do, and agrees with every way of true and false", () => {
  assert.deepEqual(answer(four, { ask: "which", are: "knights" }), { text: "2 and 4" });
  assert.deepEqual(answer(four, { ask: "how-many", are: "liars" }), { number: 2 });
  assert.deepEqual(answer(four, { ask: "truthful", of: "3" }), { truth: false });
  // Exactly k are false, k from 1 to n, leaves one true.
  for (const n of [3, 7, 12]) {
    const counts = list(...Array.from({ length: n }, (_, i) => ({ liars: i + 1 })));
    assert.deepEqual(answer(counts, { ask: "which", are: "knights" }), { text: String(n - 1) });
  }
  // Two that call each other false leave open which, and not how many.
  const pair = list({ is: "liar", of: "2" }, { is: "liar", of: "1" }, { knights: 2 });
  const which = answer(pair, { ask: "how-many", are: "knights" });
  const every = [0, 1, 2, 3, 4, 5, 6, 7].filter((m) => {
    const t = [1, 2, 4].map((b) => (m & b) !== 0);
    return t[0] === !t[1] && t[1] === !t[0] && t[2] === (t.filter(Boolean).length === 2);
  });
  const counts = [...new Set(every.map((m) => [1, 2, 4].filter((b) => m & b).length))];
  assert.deepEqual(
    which,
    counts.map((number) => ({ number })),
  );
});

test("a list is refused with what it does not go with, each at its path", () => {
  const with_ = (more: object) => checked({ ...four, ...more });
  assert.deepEqual(
    with_({
      layout: "row",
      columns: 2,
      prize: "thing.coin",
      racers: ["Zip", "Zap", "Zed"],
      all: { liars: 1 },
      rule: "one-true",
    }),
    [
      "rule: each sentence of a list is true or false; use the rule knights-liars",
      "layout: the sentences of a list stand one under another; leave layout out",
      "columns: the sentences of a list stand one under another; leave columns out",
      "prize: a list hides nothing; leave prize out",
      "racers: a list speaks of itself, not of a race; leave racers out",
      "all: each sentence of a list is its own; leave all out",
    ],
  );
  const says = { liars: 1 };
  assert.deepEqual(checked(list(says, says)), ["items: must hold at least 3"]);
  assert.deepEqual(checked(list(...Array.from({ length: 13 }, () => says))), [
    "items: must hold at most 12",
  ]);
  const items = [
    { label: "1", says, thing: "person.girl" },
    { label: "3", says },
    { label: "A", says, fill: "red" },
  ];
  assert.deepEqual(with_({ items }), [
    "items[0].thing: a sentence of a list has a number alone; leave thing out",
    'items[1].label: the sentences of a list are numbered in order; this is "2"',
    'items[2].label: the sentences of a list are numbered in order; this is "3"',
    "items[2].fill: a sentence of a list has a number alone; leave fill out",
  ]);
  const head = "a sentence of a list says how many of them, or which other one, are true or false";
  const other = "must be the number of another sentence, one of";
  assert.deepEqual(
    checked(
      list(
        { neighbours: "liars" },
        { prize: "here" },
        { place: 1, of: "Zip" },
        { is: "liar", of: "me" },
        { is: "liar", of: "5" },
        { and: [{ is: "knight", of: "above" }, { liars: 8 }] },
        { is: "liar", of: 1 },
      ),
    ),
    [
      `items[0].says.neighbours: ${head}`,
      `items[1].says.prize: ${head}`,
      `items[2].says.place: ${head}`,
      `items[3].says.of: ${other} 1, 2, 3, 5, 6, 7`,
      `items[4].says.of: ${other} 1, 2, 3, 4, 6, 7`,
      `items[5].says.and[0].of: ${other} 1, 2, 3, 4, 5, 7`,
      "items[5].says.and[1].liars: must be from 0 to 7",
      'items[6].says.of: must be the number of another sentence, as "2"',
    ],
  );
  // A list no way of true and false agrees with, and facts that are not the list's.
  assert.match(
    checked(list({ is: "liar", of: "2" }, { is: "knight", of: "1" }, { liars: 0 }))[0]!,
    /^items: no way of telling truth from lies/,
  );
  assert.deepEqual(with_({ facts: { liars: ["1", "3"] } }), []);
  assert.deepEqual(with_({ facts: { liars: ["1"] } }), [
    "facts: the statements and the rule do not allow them",
  ]);
});

const speakers = (liars?: unknown, more: object = {}): Obj => ({
  kind: "signs",
  look: "people",
  rule: "knights-liars",
  items: [
    { label: "A", says: { is: "liar", of: "B" } },
    { label: "B", says: { is: "liar", of: "C" } },
    { label: "C", says: { is: "liar", of: "A" } },
  ],
  ...(liars === undefined ? {} : { liars }),
  ...more,
});

test("the banner tells how many lie, and only the worlds with as many are left", () => {
  const pair = speakers(1, {
    items: [
      { label: "A", says: { is: "liar", of: "B" } },
      { label: "B", says: { is: "liar", of: "A" } },
      { label: "C", says: { is: "knight", of: "me" } },
    ],
  });
  assert.deepEqual(checked(pair), []);
  const banner = (scene: Obj, lang: "en" | "ru") =>
    drawnWords(render(scene, noto, { lang }).svg).join(" ");
  assert.match(banner(pair, "en"), /Exactly one of them is a liar\./);
  assert.match(banner(pair, "ru"), /Лжецов среди них ровно один\./);
  const two = { ...pair, liars: 2 };
  assert.match(banner(two, "en"), /Exactly 2 of them are liars\./);
  assert.match(banner(two, "ru"), /Лжецов среди них ровно 2\./);
  const truthful = { ask: "truthful", of: "C" };
  assert.deepEqual(answer(pair, truthful), { truth: true });
  assert.deepEqual(answer(two, truthful), { truth: false });
  assert.equal(prove("signs", { ...pair, liars: undefined }, truthful).proved, false);
  assert.ok(prove("signs", pair, truthful).reads.includes("liars"));
  // The count itself is on the picture.
  for (const ask of ["how-many", "most", "fewest"])
    for (const are of ["knights", "liars"])
      assert.throws(
        () => answer(pair, { ask, are }),
        /question\.ask: the banner of the scene tells how many lie already/,
      );
});

test("a list and a race tell how many lie in their own words", () => {
  const told = { ...list({ liars: 1 }, { liars: 2 }, { liars: 3 }), liars: 2 };
  assert.deepEqual(checked(told), []);
  assert.match(signs.describe(told), / Exactly 2 of them are false\./);
  const one = { ...list({ liars: 1 }, { is: "knight", of: "1" }, { liars: 2 }), liars: 1 };
  const ru = new Tongue("ru");
  assert.match(signs.describe(one), / Exactly one of them is false\./);
  assert.match(signs.describe(one, ru), /Неверных предложений среди них ровно одно\./);
  const race = speakers(2, { racers: ["Ann", "Ben", "Max"] });
  assert.match(signs.describe(race), / Exactly 2 of the speakers are liars\./);
  assert.match(signs.describe(race, ru), / Из тех, кто говорит, лжецов ровно 2\./);
});

test("the number of liars is of the rule knights-liars, and a statement does not tell it twice", () => {
  assert.match(checked(speakers(0))[0]!, /^liars: must be from 1 to 3/);
  assert.match(checked(speakers(4))[0]!, /^liars: must be from 1 to 3/);
  assert.ok(
    checked({ ...speakers(1), rule: "one-true" }).includes(
      "liars: only the rule knights-liars has liars to count",
    ),
  );
  const told = { ...list({ liars: 1 }, { liars: 2 }, { liars: 3 }), liars: 2 };
  assert.throws(
    () => answer(told, { ask: "which", are: "liars" }, { liars: 2 }),
    /givens\.liars: the banner of the scene tells how many lie already/,
  );
});

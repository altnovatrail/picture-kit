import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import {
  holds,
  type Says,
  type Sentence,
  type SignsScene,
  signs,
  type World,
  wordsOf,
  wordsRu,
  worlds,
} from "../src/kinds/signs.ts";
import { Tongue } from "../src/lang.ts";
import type { Obj } from "../src/read.ts";
import { check, render } from "../src/render.ts";
import { drawnWords, latin } from "./uses.ts";

// Two sentences on one sign, two joined by "and" or "or", and a race: what they say, when they are
// true and what refuses them.

const item = (label: string, says?: unknown): Obj => ({ label, says });
const people = (rule: string, items: Obj[], more: Obj = {}): Obj => ({
  kind: "signs",
  look: "people",
  rule,
  items,
  ...more,
});
const words = (scene: Obj, says: unknown, i?: number) =>
  wordsOf(scene as unknown as SignsScene, says as Says, i);
const texts = { Fizz: "Физз", Zip: "Зип", Tab: "Таб", Kay: "Кей", May: "Мэй" };
const inRu = (scene: Obj, says: unknown, i?: number) =>
  wordsRu(scene as unknown as SignsScene, says as Says, new Tongue("ru", texts), i);
const here = { prize: "here" };
const not = { prize: "not-here" };
const at = (label: string) => ({ prize: "in", at: label });
const notAt = (label: string) => ({ prize: "not-in", at: label });
const is = (what: "liar" | "knight", of: string) => ({ is: what, of });
const place = (n: number, of: string) => ({ place: n, of });
const notPlace = (n: number, of: string) => ({ place: n, of, not: true });

const whistle = people(
  "half-true",
  [
    item("Ada", [not, notAt("Bo")]),
    item("Bo", [at("Ada"), at("Cy")]),
    item("Cy", [not, at("Di")]),
    item("Di", [at("Ada"), here]),
  ],
  { prize: "thing.key" },
);
const race = people(
  "half-true",
  [
    item("Kay", [place(4, "Zip"), place(2, "Dot")]),
    item("Leo", [place(3, "Zip"), place(1, "Tab")]),
    item("May", [place(3, "Fizz"), place(4, "Tab")]),
  ],
  { racers: ["Fizz", "Dot", "Zip", "Tab"] },
);
const runners = people("one-true", [item("Ada", here), item("Bo", here), item("Fizz", here)], {
  racers: ["Ada", "Bo", "Fizz"],
});
const knights = people("knights-liars", [item("Ned"), item("Ola"), item("Pia")], {
  prize: "thing.key",
});
const liars = { ...knights, rule: "one-true" };
const boxes: Obj = {
  kind: "signs",
  rule: "one-true",
  prize: "thing.key",
  items: [item("1", { or: [at("2"), at("3")] }), item("2", not), item("3", at("1"))],
};
const doors = { ...boxes, look: "doors" };
const chests: Obj = { kind: "signs", look: "chests", rule: "gold", items: boxes.items };

test("under half-true each item says two sentences on one sign, and the banner tells the rule", () => {
  assert.deepEqual(check(whistle), []);
  const { svg, alt } = render(whistle, noto);
  assert.match(
    alt,
    /One of them has the key\. Each one says two things: one is true, one is false\. Ada says: "I do not have the key\. Bo does not have the key\." Bo says: "Ada has the key\. Cy has the key\."/,
  );
  assert.equal(svg.split('class="sign"').length - 1, 4);
  // The second sentence starts on a line of its own.
  assert.ok(drawnWords(svg).includes("Cy has the key."));
  const ru = render(whistle, noto, { lang: "ru" });
  assert.match(
    ru.alt,
    /У кого-то из них ключ\. Каждый говорит две фразы: одна верна, другая нет\. Ада говорит: «Ключ не у меня\. Ключ не у Бо»\./,
  );
  assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), []);
  const signed = {
    ...boxes,
    rule: "half-true",
    items: [item("1", [here, at("2")]), item("2", [here, at("1")]), item("3", [here, not])],
  };
  assert.match(
    signs.describe(signed),
    /One box hides the key\. Each sign says two things: one is true, one is false\. The sign on box 1 says: "The key is here\. The key is in box 2\."/,
  );
  assert.match(
    render(signed, noto, { lang: "ru" }).alt,
    /В каждой надписи две фразы: одна верна, другая нет\. На коробке 1 надпись: «Ключ здесь\. Ключ в коробке 2»\./,
  );
});

test("a sign with two sentences or two joined holds more lines, and reads on a phone", () => {
  for (const scene of [whistle, race]) {
    for (const lang of ["en", "ru"] as const) {
      const { svg, width } = render(scene, noto, { lang, texts, sheet: "narrow" });
      assert.ok(width <= 424, `${width}`);
      const sizes = [...svg.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));
      assert.ok(Math.min(...sizes) >= 14);
    }
  }
  const long = { and: [{ prize: "next" }, is("liar", "right")] };
  const four = people(
    "one-false",
    [item("Ada", long), item("Bo", here), item("Cy", not), item("Di", not)],
    { prize: "thing.lantern" },
  );
  assert.deepEqual(check(four), []);
});

test("a race names its racers in no order, and a speaker who races says I", () => {
  assert.deepEqual(check(race), []);
  assert.match(
    signs.describe(race),
    /May, a child\. Fizz, Dot, Zip and Tab took places 1 to 4 in some order\. Each speaker says two things: one is true, one is false\. Kay says: "Zip was fourth\. Dot was second\."/,
  );
  assert.match(
    render(race, noto, { lang: "ru", texts }).alt,
    /Физз, Дот, Зип и Таб заняли места с 1 по 4 в каком-то порядке\. У каждого, кто говорит, две фразы: одна верна, другая нет\. Кей говорит: «Зип на четвёртом месте\. Дот на втором месте»\./,
  );
  assert.equal(words(runners, place(3, "Ada"), 0), "I was third.");
  assert.equal(words(runners, notPlace(3, "Ada"), 0), "I was not third.");
  assert.equal(words(runners, notPlace(3, "Ada"), 1), "Ada was not third.");
  assert.equal(inRu(runners, notPlace(3, "Ada"), 0), "Я не на третьем месте.");
  assert.equal(inRu(runners, place(2, "Ada"), 1), "Ада на втором месте.");
  // A box of the same label is no racer.
  const signed = { ...runners, look: "boxes" };
  assert.equal(words(signed, place(3, "Ada"), 0), "Ada was third.");
});

test("the rule of a race speaks of the speakers, never of the racers", () => {
  const cases: [string, string, string][] = [
    [
      "one-true",
      "Exactly one speaker tells the truth.",
      "Из тех, кто говорит, ровно один говорит правду.",
    ],
    ["one-false", "Exactly one speaker is lying.", "Из тех, кто говорит, ровно один лжёт."],
    ["all-false", "Every speaker is lying.", "Все, кто говорит, лгут."],
    ["knights-liars", "Each speaker is a knight, who always", "Каждый, кто говорит, — рыцарь,"],
  ];
  for (const [rule, en, ru] of cases) {
    const says = [place(1, "Ada"), place(2, "Ada"), place(3, "Ada")];
    const scene = people(
      rule,
      ["Kay", "Leo", "May"].map((l, i) => item(l, says[i])),
      { racers: ["Ada", "Bo", "Cy", "Di"] },
    );
    if (rule === "one-false") {
      // Two of three places of one racer are never both true: two say where she was not.
      scene.items = [item("Kay", says[0]), item("Leo", notPlace(1, "Bo")), item("May", says[0])];
      (scene.items as Obj[])[1] = item("Leo", notPlace(1, "Ada"));
    }
    assert.deepEqual(check(scene), [], rule);
    assert.ok(signs.describe(scene).includes(`in some order. ${en}`), rule);
    assert.ok(render(scene, noto, { lang: "ru", texts }).alt.includes(`порядке. ${ru}`), rule);
  }
  const boxed = {
    ...runners,
    look: "boxes",
    items: [place(1, "Bo"), place(2, "Bo")].map((says, i) => item(String(i + 1), says)),
  };
  assert.match(signs.describe(boxed), /in some order\. Exactly one sign is true\./);
  assert.match(
    render(boxed, noto, { lang: "ru", texts }).alt,
    /порядке\. Ровно одна надпись верна\./,
  );
});

test("two sentences joined are short where their parts are alike, else one after the other", () => {
  const cases: [Obj, Obj, string, string][] = [
    [
      boxes,
      { or: [at("2"), at("3")] },
      "The key is in box 2 or in box 3.",
      "Ключ в коробке 2 или в коробке 3.",
    ],
    [
      boxes,
      { and: [not, notAt("3")] },
      "The key is not here and not in box 3.",
      "Ключ не здесь и не в коробке 3.",
    ],
    [
      boxes,
      { or: [here, notAt("3")] },
      "The key is here or not in box 3.",
      "Ключ здесь или не в коробке 3.",
    ],
    // Said shortly, "not here or in box 3" could be read as neither.
    [
      boxes,
      { or: [not, at("3")] },
      "The key is not here, or the key is in box 3.",
      "Ключ не здесь, или ключ в коробке 3.",
    ],
    [
      doors,
      { or: [{ prize: "left" }, { prize: "next" }] },
      "The key is somewhere to the left or behind a door next to this one.",
      "Ключ где-то слева или за соседней дверью.",
    ],
    [
      boxes,
      { and: [here, is("liar", "2")] },
      "The key is here, and the sign on box 2 is false.",
      "Ключ здесь, и надпись на коробке 2 неверна.",
    ],
    [
      boxes,
      { and: [is("liar", "2"), is("liar", "3")] },
      "The signs on box 2 and box 3 are false.",
      "Надписи на коробке 2 и на коробке 3 неверны.",
    ],
    [
      boxes,
      { and: [is("knight", "2"), is("knight", "3")] },
      "The signs on box 2 and box 3 are true.",
      "Надписи на коробке 2 и на коробке 3 верны.",
    ],
    [
      boxes,
      { or: [is("knight", "2"), is("knight", "3")] },
      "The sign on box 2 or box 3 is true.",
      "Надпись на коробке 2 или на коробке 3 верна.",
    ],
    [
      boxes,
      { or: [is("knight", "2"), { liars: 2, least: true }] },
      "The sign on box 2 is true, or at least 2 of these signs are false.",
      "Надпись на коробке 2 верна, или хотя бы 2 из этих надписей неверны.",
    ],
    [
      chests,
      { and: [is("liar", "2"), is("liar", "3")] },
      "Chests 2 and 3 are empty.",
      "Сундуки 2 и 3 пустые.",
    ],
    [
      chests,
      { and: [is("knight", "2"), is("knight", "3")] },
      "Chests 2 and 3 hold gold.",
      "В сундуке 2 и в сундуке 3 золото.",
    ],
    [
      chests,
      { or: [is("liar", "2"), is("liar", "3")] },
      "Chest 2 or chest 3 is empty.",
      "Сундук 2 или сундук 3 пустой.",
    ],
    [
      chests,
      { or: [is("knight", "2"), is("knight", "3")] },
      "Chest 2 or chest 3 holds gold.",
      "В сундуке 2 или в сундуке 3 золото.",
    ],
    [
      chests,
      { or: [is("liar", "2"), is("knight", "3")] },
      "Chest 2 is empty, or chest 3 holds gold.",
      "Сундук 2 пустой, или в сундуке 3 золото.",
    ],
    [
      knights,
      { and: [is("liar", "Ola"), is("liar", "Pia")] },
      "Ola and Pia are liars.",
      "Ола и Пия — лжецы.",
    ],
    [
      knights,
      { or: [is("liar", "Ola"), is("liar", "Pia")] },
      "Ola or Pia is a liar.",
      "Ола или Пия — лжец.",
    ],
    [
      knights,
      { and: [is("knight", "Ola"), is("knight", "Pia")] },
      "Ola and Pia are knights.",
      "Ола и Пия — рыцари.",
    ],
    [
      knights,
      { or: [is("liar", "me"), is("knight", "Pia")] },
      "I am a liar, or Pia is a knight.",
      "Я — лжец, или Пия — рыцарь.",
    ],
    [
      knights,
      { or: [is("knight", "Pia"), is("liar", "me")] },
      "Pia is a knight, or I am a liar.",
      "Пия — рыцарь, или я — лжец.",
    ],
    [
      knights,
      { and: [is("liar", "Ola"), is("liar", "me")] },
      "Ola is a liar, and I am a liar.",
      "Ола — лжец, и я — лжец.",
    ],
    [
      knights,
      { or: [is("liar", "right"), is("liar", "Ola")] },
      "The one right of me is a liar, or Ola is a liar.",
      "Мой сосед справа — лжец, или Ола — лжец.",
    ],
    [
      knights,
      { and: [here, { neighbours: "liars" }] },
      "I have the key, and all my neighbours are liars.",
      "Ключ у меня, и все мои соседи — лжецы.",
    ],
    [
      liars,
      { and: [is("knight", "Ola"), is("knight", "Pia")] },
      "Ola and Pia tell the truth.",
      "Ола и Пия говорят правду.",
    ],
    [
      liars,
      { or: [is("knight", "Ola"), is("knight", "Pia")] },
      "Ola or Pia tells the truth.",
      "Ола или Пия говорит правду.",
    ],
    [
      liars,
      { and: [is("liar", "Ola"), is("liar", "Pia")] },
      "Ola and Pia are lying.",
      "Ола и Пия лгут.",
    ],
    [
      liars,
      { or: [is("liar", "Ola"), is("liar", "Pia")] },
      "Ola or Pia is lying.",
      "Ола или Пия лжёт.",
    ],
    [liars, { or: [at("Ola"), at("Pia")] }, "Ola or Pia has the key.", "Ключ у Олы или у Пии."],
    [
      liars,
      { and: [notAt("Ola"), notAt("Pia")] },
      "Neither Ola nor Pia has the key.",
      "Ключ не у Олы и не у Пии.",
    ],
    [
      liars,
      { or: [notAt("Ola"), notAt("Pia")] },
      "Ola does not have the key, or Pia does not have the key.",
      "Ключ не у Олы или не у Пии.",
    ],
    [
      liars,
      { or: [here, { prize: "left" }] },
      "I have the key, or someone to the left of me has the key.",
      "Ключ у меня или у кого-то слева от меня.",
    ],
    [
      liars,
      { and: [is("liar", "Ola"), notAt("Pia")] },
      "Ola is lying, and Pia does not have the key.",
      "Ола лжёт, и ключ не у Пии.",
    ],
    [
      runners,
      { or: [place(1, "Bo"), place(3, "Bo")] },
      "Bo was first or third.",
      "Бо на первом или на третьем месте.",
    ],
    [
      runners,
      { and: [notPlace(1, "Ada"), notPlace(3, "Ada")] },
      "I was not first and not third.",
      "Я не на первом и не на третьем месте.",
    ],
    [
      runners,
      { or: [place(2, "Bo"), place(2, "Fizz")] },
      "Bo or Fizz was second.",
      "На втором месте Бо или Физз.",
    ],
    [
      runners,
      { and: [notPlace(2, "Bo"), notPlace(2, "Fizz")] },
      "Neither Bo nor Fizz was second.",
      "На втором месте не Бо и не Физз.",
    ],
    [
      runners,
      { or: [notPlace(2, "Bo"), notPlace(2, "Fizz")] },
      "Bo was not second, or Fizz was not second.",
      "Бо не на втором месте, или Физз не на втором месте.",
    ],
    [
      runners,
      { or: [place(2, "Ada"), place(2, "Fizz")] },
      "I was second, or Fizz was second.",
      "Я на втором месте, или Физз на втором месте.",
    ],
    [
      runners,
      { and: [place(2, "Bo"), notPlace(1, "Fizz")] },
      "Bo was second, and Fizz was not first.",
      "Бо на втором месте, и Физз не на первом месте.",
    ],
    [
      runners,
      { and: [place(1, "Bo"), place(2, "Ada")] },
      "Bo was first, and I was second.",
      "Бо на первом месте, и я на втором месте.",
    ],
  ];
  for (const [scene, says, en, ru] of cases) {
    assert.equal(words(scene, says, 0), en);
    assert.equal(inRu(scene, says, 0), ru);
  }
  // A holder whose name the kind cannot decline takes a comma after its clause.
  const unnamed = people("one-true", [item("Ed", here), item("Bo", here)], { prize: "thing.key" });
  assert.equal(
    wordsRu(
      unnamed as unknown as SignsScene,
      { or: [at("Ed"), at("Bo")] } as Says,
      new Tongue("ru", { Ed: "Эд" }),
    ),
    "Ключ у того, кого зовут Эд, или у Бо.",
  );
});

test("a count with least is worded at least, by people, signs and gold", () => {
  const cases: [Obj, Obj, string, string][] = [
    [
      knights,
      { liars: 1, least: true },
      "At least 1 of us is a liar.",
      "Среди нас хотя бы 1 лжец.",
    ],
    [
      knights,
      { knights: 3, least: true },
      "At least 3 of us are knights.",
      "Среди нас хотя бы 3 рыцаря.",
    ],
    [
      boxes,
      { knights: 1, least: true },
      "At least 1 of these signs is true.",
      "Хотя бы 1 из этих надписей верна.",
    ],
    [
      chests,
      { liars: 2, least: true },
      "At least 2 chests are empty.",
      "Хотя бы 2 сундука пустые.",
    ],
    [
      chests,
      { knights: 2, least: true },
      "At least 2 chests hold gold.",
      "Золото хотя бы в 2 сундуках.",
    ],
  ];
  for (const [scene, says, en, ru] of cases) {
    assert.equal(words(scene, says), en);
    assert.equal(inRu(scene, says), ru);
  }
});

test("a joined statement, a place and a count with least are true or false in a world", () => {
  const s = race as unknown as SignsScene;
  const w: World = { prize: undefined, truth: [true, false, false], order: [0, 1, 2, 3] };
  const says = (x: unknown) => holds(s, 0, x as Says, w);
  assert.ok(says(place(1, "Fizz")) && !says(place(2, "Fizz")));
  assert.ok(says(notPlace(2, "Fizz")) && !says(notPlace(1, "Fizz")));
  assert.ok(says({ and: [place(1, "Fizz"), place(2, "Dot")] }));
  assert.ok(!says({ and: [place(1, "Fizz"), place(3, "Dot")] }));
  assert.ok(says({ or: [place(1, "Fizz"), place(2, "Dot")] }), "both are true, and so is or");
  assert.ok(says({ or: [place(1, "Fizz"), place(3, "Dot")] }));
  assert.ok(!says({ or: [place(2, "Fizz"), place(3, "Dot")] }));
  assert.ok(says({ liars: 1, least: true }) && says({ liars: 2, least: true }));
  assert.ok(!says({ liars: 3, least: true }) && !says({ liars: 1 }));
  assert.ok(says({ knights: 1, least: true }) && !says({ knights: 2, least: true }));
});

test("what the new sentences, a race and half-true cannot take is refused with its path", () => {
  const first = (scene: Obj, says: unknown): Obj => ({
    ...scene,
    items: (scene.items as Obj[]).map((it, i) => (i === 0 ? { ...it, says } : it)),
  });
  const seven = people(
    "half-true",
    ["A", "B", "C", "D", "E", "F", "G", "H"].map((l) => item(l, [here, not])),
    { prize: "thing.key", layout: "grid", columns: 4 },
  );
  const cases: [Obj, string][] = [
    [first(whistle, here), "items[0].says: under the rule half-true each says two sentences"],
    [first(whistle, { or: [here, at("Bo")] }), "items[0].says: under the rule half-true"],
    [first(whistle, [here]), "items[0].says: must hold at least 2"],
    [first(whistle, [here, here]), "items[0].says: the two sentences say the same"],
    [first(whistle, [here, is("liar", "Bo")]), "items[0].says[1]: under the rule half-true a"],
    [first(whistle, [{ liars: 1 }, here]), "items[0].says[0]: under the rule half-true a"],
    [first(whistle, [here, { or: [here, not] }]), "items[0].says[1]: under the rule half-true a"],
    [first(whistle, [here, 5]), "items[0].says[1]: must be a statement"],
    [first(whistle, [here, place(1, "Bo")]), "items[0].says[1].place: there is no race"],
    [seven, "items: under the rule half-true at most 6"],
    [{ ...whistle, all: here }, "all: under the rule half-true"],
    [{ ...whistle, facts: { liars: ["Ada"] } }, "facts.liars: under the rule half-true"],
    [{ ...whistle, facts: { prize: "Bo" } }, "facts: the statements and the rule do not allow"],
    [
      {
        ...whistle,
        items: [item("Ada", [here, not]), item("Bo", [here, not])],
        facts: { prize: "Bo" },
      },
      "facts: the statements and the rule also allow the key in Ada",
    ],
    [first(boxes, [here, not]), "items[0].says: only under the rule half-true"],
    [first(boxes, { or: [here] }), "items[0].says.or: must hold at least 2"],
    [first(boxes, { or: [here, here] }), "items[0].says.or: the two sentences say the same"],
    [first(boxes, { and: [here, { or: [here, not] }] }), "items[0].says.and[1]: is joined itself"],
    [first(boxes, { and: [here, not], or: [here, not] }), "items[0].says.or: not a member"],
    [first(boxes, { and: [here, at("9")] }), "items[0].says.and[1].at: must be the label"],
    [first(boxes, { liars: 0, least: true }), "items[0].says.liars: must be from 1 to 3"],
    [first(boxes, { liars: 1, least: 2 }), "items[0].says.least: must be true"],
    [
      first(race, [place(5, "Zip"), place(1, "Tab")]),
      "items[0].says[0].place: must be from 1 to 4",
    ],
    [
      first(race, [place(1, "Bo"), place(1, "Tab")]),
      "items[0].says[0].of: must be one of the racers",
    ],
    [
      first(race, [{ ...place(1, "Dot"), not: false }, place(1, "Tab")]),
      "items[0].says[0].not: must be true",
    ],
    [{ ...race, racers: ["Fizz", "Dot"] }, "racers: must hold at least 3"],
    [{ ...race, racers: ["Fizz", "Dot", "Dot"] }, "racers[2]: Dot races already"],
    [{ ...race, racers: ["Fizz", "Dot", "Zip", "Tabitha-Jo"] }, "racers[3]: "],
    [{ ...race, racers: ["I", "Dot", "Zip", "Tab"] }, "racers[0]: a name is one word"],
    [{ ...race, racers: ["Fizz", "Dot", "Zip", "tab"] }, "racers[3]: a name is one word"],
    [{ ...race, racers: ["Fizz", "Dot", "A and B"] }, "racers[2]: a name is one word"],
    [{ ...race, racers: ["Fizz", "Dot", 7] }, "racers[2]: must be a text"],
    [{ ...race, prize: "thing.key" }, "racers: a scene has a prize or a race"],
    [{ ...race, rule: "gold", look: "boxes" }, "racers: the rule gold"],
    [{ ...race, rule: "one-true", all: place(1, "Zip") }, "racers: in a race each says"],
  ];
  for (const [scene, problem] of cases) {
    const problems = check(scene);
    assert.ok(
      problems.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(problems)}`,
    );
  }
});

test("round a ring the joined words take a card of more lines, inside the ring of people", () => {
  const ring = (all: unknown): Obj => ({
    kind: "signs",
    look: "people",
    layout: "ring",
    rule: "knights-liars",
    all,
    items: ["Ada", "Bo", "Cy", "Di", "Eva", "Fin", "Gus", "Mo"].map((label) => ({ label })),
  });
  const two = ring({ or: [{ neighbours: "mixed" }, is("liar", "opposite")] });
  assert.deepEqual(check(two), []);
  const { svg, alt } = render(two, noto, { lang: "ru" });
  assert.match(
    alt,
    /«Один мой сосед — рыцарь, а другой — лжец, или тот, кто напротив меня, — лжец»/,
  );
  assert.ok(drawnWords(svg).length >= 8 + 1 + 4);
  // The card's corners stay clear of the people: those of a ring of 8 stand 150 from its middle.
  const plain: Sentence[] = [
    ...(["liars", "mixed", "a-knight"] as const).map((neighbours) => ({ neighbours })),
    { is: "knight", of: "opposite" },
    { liars: 3, least: true },
  ];
  for (const a of plain)
    for (const b of plain) {
      const scene = ring({ or: [a, b] });
      if (a === b || worlds(scene as unknown as SignsScene).length === 0) continue;
      for (const lang of ["en", "ru"] as const) {
        const card = /<g class="sign"><rect [^>]*width="([\d.]+)" height="([\d.]+)"/.exec(
          render(scene, noto, { lang }).svg,
        )!;
        const corner = Math.hypot(Number(card[1]) / 2, Number(card[2]) / 2);
        assert.ok(corner <= 150 - 30, `${lang} ${JSON.stringify([a, b])}: ${corner}`);
      }
    }
});

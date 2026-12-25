import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import {
  afterLog,
  breaks,
  brokenIn,
  costOf,
  costs,
  cross,
  mostCharacters,
  movesOf,
  nameOf,
  namesOf,
  onBank,
  type RiverScene,
  river,
  startOf,
} from "../src/kinds/river.ts";
import { type Say, tongueOf } from "../src/lang.ts";
import { objects } from "../src/objects.ts";
import { Pen, textWidth } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { check, describe, render } from "../src/render.ts";
import { drawnWords, examples, latin, uses } from "./uses.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  river.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = river.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

const parts = (svg: string, name: string) => svg.split(`class="${name}"`).length - 1;
const texts = (svg: string, t: string) => svg.split(`>${t}</text>`).length - 1;
const code = (id: string) => objects[id]!.code;
const gallery = examples("river") as RiverScene[];
const at = (n: number) => gallery[n] as unknown as Obj;
const scene = (more: Obj): Obj => ({ kind: "river", ...more });

test("every bank, character, sign, oar, boat, seat and crossing of the log is drawn once", () => {
  const logged = drawn(at(6)).svg;
  assert.equal(parts(logged, "bank"), 2);
  assert.equal(parts(logged, "river"), 1);
  assert.equal(parts(logged, "character"), 4);
  assert.equal(parts(logged, "rule"), 2 + 1, "two rules and the sign of who rows");
  assert.equal(parts(logged, "no"), 2);
  assert.equal(parts(logged, "oar"), 1 + 1, "the oar of the sign and Tom's");
  assert.equal(texts(logged, "without"), 2);
  assert.equal(texts(logged, "rows"), 1);
  assert.equal(parts(logged, "boat"), 1);
  assert.equal(parts(logged, "seat"), 2);
  assert.equal(texts(logged, "holds 2"), 1);
  assert.equal(parts(logged, "log"), 1);
  assert.equal(parts(logged, "trip"), 3);
  for (const k of ["1.", "2.", "3."]) assert.equal(texts(logged, k), 1, k);
  // Tom stands on the bank, under two rules and in every crossing.
  assert.equal(uses(logged, code("person.boy")), 1 + 2 + 3);
  assert.equal(uses(logged, code("animal.fox")), 1 + 1 + 1);
  assert.equal(uses(logged, code("animal.rabbit")), 1 + 2 + 1);
  assert.equal(uses(logged, code("veg.carrot")), 1 + 1);
  assert.equal(texts(logged, "Tom"), 1 + 2 + 3);

  const herd = drawn(at(11)).svg;
  assert.equal(parts(herd, "character"), 6);
  assert.equal(parts(herd, "rule"), 1);
  assert.equal(parts(herd, "oar"), 0);
  assert.equal(texts(herd, "&gt;"), 1);
  assert.equal(uses(herd, code("animal.goat")), 3 + 1);
  assert.equal(uses(herd, code("animal.lion")), 3 + 1);
  assert.equal(parts(herd, "log"), 0);

  const heavy = drawn(at(1)).svg;
  assert.equal(parts(heavy, "rule"), 0);
  assert.equal(texts(heavy, "30 kg"), 2);
  assert.equal(texts(heavy, "20 kg"), 1);
  assert.equal(texts(heavy, "up to 50 kg"), 1);
  const slow = drawn(at(19)).svg;
  for (const t of ["1 min", "3 min", "6 min", "8 min", "12 min"])
    assert.equal(texts(slow, t), 1, t);
  assert.equal(parts(drawn(at(18)).svg, "seat"), 3);

  // A log of more than five crossings stands in two columns, its picture no wider.
  const long = drawn(scene({ ...at(5), log: [[0, 2], [0], [0, 1], [0, 2], [0, 3], [0], [0, 2]] }));
  assert.equal(parts(long.svg, "trip"), 7);
  assert.equal(long.width, drawn(at(5)).width);
});

test("the crossing's own working: states, moves, the rules and the costs", () => {
  const classic = gallery[5]!;
  assert.deepEqual(startOf(classic), { right: 0, boat: "left" });
  assert.deepEqual(startOf(gallery[13]!), { right: 0b101, boat: "right" });
  assert.deepEqual(onBank(gallery[13]!, startOf(gallery[13]!), "left"), [1, 3]);
  assert.deepEqual(cross({ right: 0, boat: "left" }, [0, 2]), { right: 0b101, boat: "right" });
  assert.equal(brokenIn(classic, { right: 0b0001, boat: "right" }), "rules[0]");
  assert.equal(brokenIn(classic, { right: 0b0101, boat: "right" }), undefined);
  assert.equal(breaks(classic, startOf(classic), [1, 2]), "no rower");
  assert.equal(breaks(classic, startOf(classic), [0, 1]), "rules[1]");
  assert.equal(breaks(classic, startOf(classic), [0, 2]), undefined);
  const bear = gallery[7]!;
  assert.equal(breaks(bear, startOf(bear), [0, 1]), "the limit");
  assert.deepEqual(movesOf(classic, startOf(classic)), [[0, 2]]);
  assert.deepEqual(movesOf(gallery[0]!, startOf(gallery[0]!)), [
    [0],
    [1],
    [2],
    [0, 1],
    [0, 2],
    [1, 2],
  ]);
  assert.equal(costOf(classic, startOf(classic)), 7);
  assert.equal(costOf(classic, { right: 0b1111, boat: "right" }), 0);
  assert.equal(costOf(gallery[17]!, startOf(gallery[17]!)), undefined);
  assert.equal(costOf(gallery[12]!, startOf(gallery[12]!), true), 17);
  assert.ok(costs(gallery[11]!).size <= 2 ** (mostCharacters + 1));
  assert.deepEqual(afterLog(gallery[9]!), {
    state: { right: 0b1111, boat: "right" },
    broken: { trip: 4, what: "rules[1]" },
  });
  assert.deepEqual(afterLog(gallery[6]!), { state: { right: 0b0111, boat: "right" } });
  assert.deepEqual(afterLog(gallery[0]!), { state: startOf(gallery[0]!) });
  assert.equal(nameOf(classic, 0), "Tom");
  assert.equal(nameOf(classic, 3), "carrot");
  assert.equal(namesOf(gallery[11]!, [0, 2, 3]), "2 goats and lion");
  assert.equal(namesOf(classic, [3, 0]), "Tom and carrot");
  assert.equal(namesOf(classic, []), "none");
});

test("each limit refuses with its path", () => {
  const two = [{ thing: "animal.fox" }, { thing: "animal.hen" }];
  const pets = [{ thing: "person.girl", label: "Mia", rows: true }, ...two];
  const boat = { seats: 2 };
  const base = { characters: pets, boat };
  const goats = (k: number) => Array.from({ length: k }, () => ({ thing: "animal.goat" }));
  const lions = (k: number) => Array.from({ length: k }, () => ({ thing: "animal.lion" }));
  const more = { more: "animal.lion", than: "animal.goat" };
  const named = (k: number) =>
    Array.from({ length: k }, (_, i) => ({ thing: "person.child", label: `Kid${"ABCDEFGH"[i]}a` }));
  const cases: [Obj, string][] = [
    [scene({ ...base, size: 3 }), "scene.size: not a member of this kind"],
    [scene({ characters: [two[0]], boat }), "characters: must hold at least 2"],
    [scene({ characters: goats(9), boat }), "characters: must hold at most 8"],
    [
      scene({ characters: [3, two[1]], boat }),
      'characters[0]: must be a character, as {"thing": "animal.goat"}',
    ],
    [
      scene({ characters: [{ ...two[0], size: 1 }, two[1]], boat }),
      "characters[0].size: not a member of a character",
    ],
    [
      scene({ characters: [{ thing: "animal.dragonx" }, two[1]], boat }),
      'characters[0].thing: must be an object of the list, as "animal.goat"',
    ],
    [
      scene({ characters: [{ ...pets[0], label: "Mildred" }, ...two], boat }),
      "characters[0].label: at most 6 characters",
    ],
    [
      scene({ characters: [pets[0], { thing: "person.boy", label: "Mia" }], boat }),
      "characters[1].label: Mia labels an earlier character",
    ],
    [
      scene({ characters: [{ ...pets[0], rows: "yes" }, ...two], boat }),
      "characters[0].rows: must be true or false",
    ],
    [
      scene({
        characters: [
          { thing: "animal.fox", weight: 0 },
          { thing: "animal.hen", weight: 2 },
        ],
        boat,
      }),
      "characters[0].weight: must be from 1 to 999",
    ],
    [
      scene({
        characters: [
          { thing: "animal.fox", time: 100 },
          { thing: "animal.hen", time: 2 },
        ],
        boat,
      }),
      "characters[0].time: must be from 1 to 99",
    ],
    [
      scene({ characters: [{ thing: "animal.fox", bank: "middle" }, two[1]], boat }),
      "characters[0].bank: must be one of left, right",
    ],
    [
      scene({ characters: [{ thing: "animal.fox", weight: 3 }, two[1]], boat }),
      "characters[1].weight: give every character's weight or none",
    ],
    [
      scene({ characters: [{ thing: "animal.goat", rows: true }, { thing: "animal.goat" }], boat }),
      "characters[1].label: looks like characters[0] and differs from it; label them apart",
    ],
    [scene({ characters: pets }), 'boat: must be a boat, as {"seats": 2}'],
    [scene({ characters: pets, boat: { seats: 2, oars: 1 } }), "boat.oars: not a member of a boat"],
    [scene({ characters: pets, boat: { seats: 5 } }), "boat.seats: must be from 1 to 4"],
    [
      scene({ characters: pets, boat: { seats: 2, side: "up" } }),
      "boat.side: must be one of left, right",
    ],
    [
      scene({
        characters: [
          { thing: "animal.fox", weight: 3 },
          { thing: "animal.hen", weight: 2 },
        ],
        boat: { seats: 2, limit: 0 },
      }),
      "boat.limit: must be from 1 to 9999",
    ],
    [
      scene({ characters: pets, boat: { seats: 2, limit: 50 } }),
      "boat.limit: a limit needs every character's weight",
    ],
    [scene({ ...base, rules: [] }), "rules: must hold at least 1"],
    [
      scene({ ...base, rules: Array.from({ length: 5 }, () => ({ apart: [1, 2], unless: 0 })) }),
      "rules: must hold at most 4",
    ],
    [scene({ ...base, rules: [3] }), 'rules[0]: must be a rule, as {"apart": [1, 2], "unless": 0}'],
    [
      scene({ ...base, rules: [{ apart: [1, 2], unless: 0, x: 1 }] }),
      "rules[0].x: not a member of a rule of apart",
    ],
    [
      scene({ ...base, rules: [{ apart: [1], unless: 0 }] }),
      "rules[0].apart: must hold at least 2",
    ],
    [
      scene({ ...base, rules: [{ apart: [1, 3], unless: 0 }] }),
      "rules[0].apart[1]: must be from 0 to 2",
    ],
    [scene({ ...base, rules: [{ apart: [1, 2] }] }), "rules[0].unless: must be a whole number"],
    [
      scene({ ...base, rules: [{ apart: [1, 1], unless: 0 }] }),
      "rules[0]: names a character twice",
    ],
    [
      scene({ characters: [...goats(2), pets[0]], boat, rules: [{ apart: [0, 2], unless: 1 }] }),
      "rules[0].apart[0]: names one of two goats with no label; label them",
    ],
    [scene({ ...base, rules: [{ ...more, x: 1 }] }), "rules[0].x: not a member of a rule of more"],
    [scene({ ...base, rules: [more] }), "rules[0].more: must be the object of some character"],
    [
      scene({ characters: goats(2), boat, rules: [{ more: "animal.goat", than: "animal.goat" }] }),
      "rules[0].than: must differ from more",
    ],
    [
      scene({ characters: two.map((c) => ({ ...c, bank: "right" })), boat }),
      "characters: everyone is on the right bank already",
    ],
    [
      scene({ characters: two, boat: { seats: 2, side: "right" } }),
      "boat.side: nobody is on the right bank to take the boat",
    ],
    [
      scene({
        characters: [{ ...pets[0], bank: "right" }, ...two],
        boat,
        rules: [{ apart: [1, 2], unless: 0 }],
      }),
      "rules[0]: the picture breaks it before anyone crosses",
    ],
    [
      scene({ characters: [...goats(2), ...lions(3)], boat, rules: [more] }),
      "rules[0]: the picture breaks it before anyone crosses",
    ],
    [
      scene({
        characters: [...goats(2), ...lions(3).map((l) => ({ ...l, bank: "right" }))],
        boat,
        rules: [more],
      }),
      "rules[0]: everyone across breaks it, so the crossing could never end",
    ],
    [scene({ ...base, log: [] }), "log: must hold at least 1"],
    [scene({ ...base, log: Array.from({ length: 11 }, () => [0]) }), "log: must hold at most 10"],
    [scene({ ...base, log: [[0, 1, 2]] }), "log[0]: must hold at most 2"],
    [scene({ ...base, log: [[0, 3]] }), "log[0][1]: must be from 0 to 2"],
    [scene({ ...base, log: [[0, 0]] }), "log[0]: names a rider twice"],
    [
      scene({ ...base, log: [[0, 2], [1]] }),
      "log[1]: fox is not on the right bank, where the boat is",
    ],
    [
      scene({
        characters: named(6),
        boat: { seats: 3 },
        log: [[0, 1, 2], [0], [0, 3, 4], [0], [0, 5], [1, 2, 3]],
      }),
      "log: a crossing would be wider than 588 px; use shorter labels",
    ],
  ];
  for (const [s, problem] of cases) {
    const found = checked(s);
    assert.ok(
      found.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(found)}`,
    );
  }
});

test("the words name every character, rule and crossing, and never how to cross", () => {
  assert.equal(
    river.describe(at(0)),
    "A river with two banks. On the left bank: Ann (a girl), Ben (a boy) and Kim (a girl). Nobody is on the right bank. A boat that holds 2 is at the left bank. Anyone can row, and the boat never crosses empty.",
  );
  assert.equal(
    river.describe(at(1)),
    "A river with two banks. On the left bank: Ivy (a girl, 30 kg), Max (a boy, 30 kg) and a dog (20 kg). Nobody is on the right bank. A boat that holds 2 and at most 50 kg is at the left bank. Anyone can row, and the boat never crosses empty.",
  );
  assert.equal(
    river.describe(at(4)),
    "A river with two banks. On the left bank: Ada (a girl, 2 min), Ben (a boy, 3 min) and a dog (4 min). Nobody is on the right bank. A boat that holds 2 is at the left bank. Anyone can row, and the boat never crosses empty. A crossing takes as long as its slowest rider.",
  );
  assert.equal(
    river.describe(at(6)),
    "A river with two banks. On the left bank: Tom (a boy, with an oar), a fox, a rabbit and a carrot. Nobody is on the right bank. A boat that holds 2 is at the left bank. Only those with an oar can row, and the boat never crosses empty. The rules, on both banks after every crossing: The fox and the rabbit may not stay together without Tom. The rabbit and the carrot may not stay together without Tom. The crossings so far: crossing 1 takes Tom and the rabbit to the right bank; crossing 2 takes Tom to the left bank; crossing 3 takes Tom and the fox to the right bank.",
  );
  assert.equal(
    river.describe(at(13)),
    "A river with two banks. On the left bank: a fox and a carrot. On the right bank: Tom (a boy, with an oar) and a rabbit. A boat that holds 2 is at the right bank. Only those with an oar can row, and the boat never crosses empty. The rules, on both banks after every crossing: The fox and the rabbit may not stay together without Tom. The rabbit and the carrot may not stay together without Tom.",
  );
  assert.equal(
    river.describe(at(15)),
    "A river with two banks. On the left bank: 3 goats and 3 lions. Nobody is on the right bank. A boat that holds 2 is at the left bank. Anyone can row, and the boat never crosses empty. The rules, on both banks after every crossing: Where there is any goat, there may not be more lions than goats. The crossings so far: crossing 1 takes a goat and a lion to the right bank; crossing 2 takes a goat to the left bank; crossing 3 takes 2 goats to the right bank; crossing 4 takes a goat to the left bank.",
  );
  assert.match(
    river.describe(
      scene({
        characters: [
          { thing: "animal.goat", weight: 30 },
          { thing: "animal.goat", weight: 30 },
          { thing: "person.boy", label: "Leo", weight: 40 },
        ],
        boat: { seats: 1, limit: 40 },
      }),
    ),
    /On the left bank: 2 goats \(each 30 kg\) and Leo \(a boy, 40 kg\)\. .* A boat that holds one and at most 40 kg/,
  );
  for (const [i, s] of gallery.entries()) {
    const words = river.describe(s as unknown as Obj);
    assert.doesNotMatch(
      words,
      /\b(?:fewest|shortest|quickest|first crossing|should|solution)\b/,
      `${i}`,
    );
    for (const c of s.characters)
      if (c.label) assert.ok(words.includes(`${c.label} (`), `example ${i}: ${c.label}`);
  }
});

test("every example passes, keeps to its width and draws the same bytes twice", () => {
  const scenes = gallery as unknown as Obj[];
  const grades = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/grades/river.json"), "utf8"),
  ) as { grade: number; why: string; skills?: string[] }[];
  assert.ok(scenes.length >= 20);
  assert.equal(grades.length, scenes.length);
  const least = { 4: 11, 5: 6, 6: 7 } as Record<number, number>;
  for (const [g, most] of Object.entries(least))
    assert.ok(grades.filter((x) => x.grade === Number(g)).length >= most, `grade ${g}`);
  for (const [i, s] of scenes.entries()) {
    const a = drawn(s);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, drawn(structuredClone(s)).svg, `example ${i}`);
    for (const m of a.svg.matchAll(/font-size="([\d.]+)"/g))
      assert.ok(Number(m[1]) >= 14, `example ${i}: text of ${m[1]} px`);
    assert.ok(grades[i]!.why.split(" ").length <= 12, `example ${i}`);
    const r = s as unknown as RiverScene;
    assert.equal(parts(a.svg, "character"), r.characters.length, `example ${i}`);
    assert.equal(parts(a.svg, "trip"), (r.log ?? []).length, `example ${i}`);
  }
});

// The Russian words and the narrow sheet.

const ru: Say = { lang: "ru", texts: { Ian: "Иан", Lee: "Ли", Eve: "Ив", Ed: "Эд" } };
const narrow: Say = { sheet: "narrow" };

/** Eight labelled and weighed characters, two who row, four rules and ten crossings: the most of all. */
const most: Obj = {
  kind: "river",
  characters: [
    { thing: "person.boy", label: "Tomas", weight: 100, rows: true },
    { thing: "animal.dog", label: "Zeynep", weight: 100 },
    { thing: "animal.cat", label: "Zoltan", weight: 100 },
    { thing: "animal.hen", label: "Samir", weight: 100 },
    { thing: "animal.goat", label: "Fatima", weight: 100, rows: true },
    { thing: "animal.fox", label: "Dilan", weight: 100 },
    { thing: "animal.bear", label: "Kenji", weight: 100 },
    { thing: "animal.frog", label: "Jamal", weight: 100 },
  ],
  boat: { seats: 2, limit: 9999 },
  rules: [
    { apart: [1, 2], unless: 0 },
    { apart: [2, 3], unless: 0 },
    { apart: [5, 6], unless: 4 },
    { apart: [6, 7], unless: 4 },
  ],
  log: [[0, 1], [0], [0, 2], [1], [1, 3], [0], [0, 4], [4], [4, 5], [0, 1]],
};

test("the Russian words name everyone, the boat, the rules and the crossings, and so do the words drawn", () => {
  const words: [number, string][] = [
    [
      13,
      "Река, у неё два берега. На левом берегу: лиса и морковка. На правом берегу: Том (мальчик, с веслом) и кролик. У правого берега стоит лодка на 2 места. Грести могут только те, у кого есть весло; пустой лодка не плавает. Правила для обоих берегов после каждой переправы: Лиса и кролик могут быть вместе, только если рядом Том. Кролик и морковка могут быть вместе, только если рядом Том.",
    ],
    [
      15,
      "Река, у неё два берега. На левом берегу: 3 козы и 3 льва. На правом берегу никого нет. У левого берега стоит лодка на 2 места. Грести может каждый; пустой лодка не плавает. Правила для обоих берегов после каждой переправы: Где есть хотя бы одна коза, там львов не может быть больше, чем коз. Переправы по порядку: 1-я, на правый берег: коза и лев; 2-я, на левый берег: коза; 3-я, на правый берег: 2 козы; 4-я, на левый берег: коза.",
    ],
    [
      26,
      "Река, у неё два берега. На левом берегу: 2 медведя (каждый: 60 кг) и 2 бобра (каждый: 30 кг). На правом берегу никого нет. У левого берега стоит лодка на 2 места, она выдерживает не больше 60 кг. Грести может каждый; пустой лодка не плавает. Переправы по порядку: 1-я, на правый берег: 2 бобра; 2-я, на левый берег: бобр; 3-я, на правый берег: медведь.",
    ],
  ];
  for (const [i, want] of words) assert.equal(describe(at(i), ru), want, `example ${i}`);
  const pets = drawnWords(render(at(27), noto, ru).svg);
  for (const word of ["без", "гребёт", "мест: 2", "Томас", "Боп", "Фип", "Мип"])
    assert.ok(pets.includes(word), `${word}: ${JSON.stringify(pets)}`);
  const heavy = drawnWords(render(at(25), noto, ru).svg);
  for (const word of ["60 кг", "30 кг", "мест: 2", "до 60 кг"])
    assert.ok(heavy.includes(word), word);
  const timed = gallery.findIndex((s) => s.characters[0]!.time !== undefined);
  assert.match(
    describe(at(timed), ru),
    /2 мин.*Переправа длится столько, сколько нужно самому медленному/,
  );
  assert.ok(drawnWords(render(at(timed), noto, ru).svg).some((w) => /^\d+ мин$/.test(w)));
  const one = scene({ characters: [{ thing: "animal.goat", rows: true }], boat: { seats: 1 } });
  assert.match(describe(one, ru), /лодка на 1 место/);
});

test("every example speaks Russian on both sheets, with no word left in English", () => {
  for (const [i, s] of gallery.entries())
    for (const say of [ru, { ...ru, ...narrow }]) {
      assert.deepEqual(check(s, say), [], `example ${i}`);
      const r = render(s, noto, say);
      assert.deepEqual(latin(r.alt), [], `example ${i}`);
      // The sign of the rule that counts is "&gt;" in the markup.
      assert.deepEqual(latin(drawnWords(r.svg).join(" "), ["gt"]), [], `example ${i}`);
    }
});

test("a label too long in Russian is refused with its path, and so is a log its labels make too wide", () => {
  const s = scene({
    characters: ["Il", "Li", "Ti", "Vi"].map((label) => ({ thing: "person.boy", label })),
    boat: { seats: 4 },
    log: [[0, 1, 2], [0], [0], [0], [0], [0]],
  });
  assert.deepEqual(check(s), []);
  const say = (long: string): Say => ({
    lang: "ru",
    texts: { Il: `${long}а`, Li: `${long}б`, Ti: `${long}в`, Vi: `${long}г` },
  });
  assert.deepEqual(check(s, say("Щ")), []);
  assert.deepEqual(check(s, say("Щщщщщ")), [
    "log: a crossing would be wider than 588 px; use shorter labels",
  ]);
  // A narrow sheet puts the labels below the riders, so the same labels fit there.
  assert.deepEqual(check(s, { ...say("Щщщщщ"), ...narrow }), []);
  assert.deepEqual(check(s, { ...say("Щщщщщщ"), ...narrow }), [
    'characters[0].label: "Щщщщщща" has more than 6 characters in ru; give a shorter one',
  ]);
});

test("a narrow sheet is 424 px wide and legible on a phone, with the most a scene may hold", () => {
  for (const say of [narrow, { ...ru, ...narrow }])
    for (const s of [...gallery, most]) {
      assert.deepEqual(check(s, say), []);
      const pen = new Pen(new Set(), tongueOf(say));
      const { width } = river.draw(s as unknown as Obj, pen);
      assert.ok(width <= 424, `${width} wide`);
      assert.ok(pen.least * Math.min(1, 358 / width) >= 9, `${pen.least} px of ${width}`);
    }
  const big = render(most, noto, { ...ru, ...narrow });
  assert.equal(big.width, 424);
  assert.equal(parts(big.svg, "character"), 8);
  assert.equal(parts(big.svg, "sign"), parts(render(most, noto).svg, "sign"));
  assert.equal(parts(big.svg, "trip"), 10);
  assert.ok(render(most, noto).width > 424);
  // What a sheet holds changes no word.
  assert.equal(describe(most, narrow), describe(most));
});

test("on a narrow sheet no two words of one line run into each other", () => {
  const { svg, width } = render(most, noto, { ...ru, ...narrow });
  const words = [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"([^>]*)>([^<]+)<\/text>/g)].map(
    (m) => {
      const size = Number(/font-size="([\d.]+)"/.exec(m[3]!)![1]);
      const w = textWidth(m[4]!, size);
      const x = Number(m[1]);
      const anchor = /text-anchor="(\w+)"/.exec(m[3]!)?.[1] ?? "start";
      const x0 = { start: x, middle: x - w / 2, end: x - w }[anchor]!;
      return { words: m[4]!, y: Number(m[2]), x0, x1: x0 + w };
    },
  );
  assert.ok(words.length > 50);
  for (const a of words) {
    assert.ok(a.x0 >= 0 && a.x1 <= width, a.words);
    for (const b of words)
      if (a !== b && Math.abs(a.y - b.y) < 8 && a.x0 <= b.x0)
        assert.ok(a.x1 <= b.x0, `${a.words} runs into ${b.words}`);
  }
});

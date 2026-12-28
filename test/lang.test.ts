import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { SceneError } from "../src/error.ts";
import { kinds } from "../src/kinds/index.ts";
import { english, isLang, nameOf, Tongue, tongueOf } from "../src/lang.ts";
import { creatures, names } from "../src/names.ts";
import { objects } from "../src/objects.ts";
import { check, describe, render } from "../src/render.ts";
import {
  adjective,
  agree,
  colorsRu,
  counted,
  described,
  listRu,
  measuresRu,
  noun,
  ordinalRu,
  plural,
} from "../src/ru.ts";
import { objectsRu } from "../src/ru-objects.ts";
import { colorNames } from "../src/style.ts";
import { count, nounOf, shapeNames, wordOf } from "../src/things.ts";
import { examples } from "./uses.ts";

test("a Russian number takes the noun's form for 1, for 2 to 4 and for the rest", () => {
  const forms = [0, 1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 101, 111, 112, 122].map((n) =>
    plural(n, "one", "few", "many"),
  );
  assert.deepEqual(forms, [
    "many",
    "one",
    "few",
    "few",
    "many",
    "many",
    "many",
    "many",
    "one",
    "few",
    "many",
    "one",
    "many",
    "many",
    "few",
  ]);
  assert.equal(plural(1.5, "one", "few", "many"), "few");
  assert.equal(plural(-1, "one", "few", "many"), "one");
  const apple = objectsRu["fruit.apple"]!;
  assert.deepEqual(
    [1, 3, 5].map((n) => counted(n, apple)),
    ["1 яблоко", "3 яблока", "5 яблок"],
  );
});

test("an adjective agrees with its noun alone and after a number", () => {
  assert.deepEqual(adjective("синий"), {
    m: "синий",
    f: "синяя",
    n: "синее",
    pl: "синие",
    gpl: "синих",
  });
  assert.deepEqual(adjective("большой"), {
    m: "большой",
    f: "большая",
    n: "большое",
    pl: "большие",
    gpl: "больших",
  });
  assert.deepEqual(adjective("хороший"), {
    m: "хороший",
    f: "хорошая",
    n: "хорошее",
    pl: "хорошие",
    gpl: "хороших",
  });
  assert.equal(adjective("маленький").pl, "маленькие");
  const star = noun("f", "звезда", "звезды", "звёзд", "звёзды");
  const ball = noun("m", "шарик", "шарика", "шариков", "шарики");
  assert.equal(agree(colorsRu.red, star), "красная");
  assert.equal(described(colorsRu.red, star, 2), "2 красные звезды");
  assert.equal(described(colorsRu.red, ball, 2), "2 красных шарика");
  assert.equal(described(colorsRu.red, ball, 21), "21 красный шарик");
  assert.equal(described(colorsRu.blue, ball), "синий шарик");
});

test("a list, a place and a unit are said the Russian way", () => {
  assert.equal(listRu([]), "");
  assert.equal(listRu(["яблоко"]), "яблоко");
  assert.equal(listRu(["яблоко", "груша", "лимон"]), "яблоко, груша и лимон");
  assert.deepEqual(
    [ordinalRu(1), ordinalRu(2, "f"), ordinalRu(3, "f"), ordinalRu(3, "n"), ordinalRu(3)],
    ["первый", "вторая", "третья", "третье", "третий"],
  );
  assert.deepEqual(
    [ordinalRu(7, "n"), ordinalRu(21), ordinalRu(21, "f"), ordinalRu(22, "n")],
    ["седьмое", "21-й", "21-я", "22-е"],
  );
  assert.equal(measuresRu("2 kg"), "2 кг");
  assert.equal(measuresRu("10min, 5 m"), "10 мин, 5 м");
  assert.equal(measuresRu("kg"), "kg");
});

test("every object, colour and shape has its Russian words", () => {
  assert.deepEqual(Object.keys(objectsRu).sort(), Object.keys(objects).sort());
  for (const [id, word] of Object.entries(objectsRu))
    for (const form of [word.one, word.few, word.many, word.pl])
      assert.match(form, /^[а-яё -]+$/u, id);
  for (const color of colorNames)
    for (const shape of shapeNames) {
      const word = nounOf({ shape, color });
      assert.match(`${word.one} ${word.few} ${word.many} ${word.pl}`, /^[а-яё ]+$/u);
    }
});

test("a thing is named in Russian by its count", () => {
  assert.equal(wordOf("fruit.pear", 1, "ru"), "груша");
  assert.equal(wordOf("fruit.pear", 2, "ru"), "груши");
  assert.equal(count("fruit.grapes", 5, "ru"), "5 гроздей винограда");
  assert.equal(count({ ball: "red", label: "A" }, 2, "ru"), "2 красных шарика A");
  assert.equal(count({ shape: "star", color: "yellow" }, 3, "ru"), "3 жёлтые звезды");
  assert.equal(wordOf({ card: "7" }, 1, "ru"), "карточка «7»");
  assert.equal(wordOf({ weight: "2 kg" }, 1, "ru"), "гиря 2 кг");
  assert.equal(wordOf({ ask: true }, 2, "ru"), "знака вопроса");
  assert.equal(wordOf({ empty: true }, 5, "ru"), "пустых мест");
  assert.equal(wordOf("no.such", 1, "ru"), "no.such");
  assert.equal(wordOf("fruit.pear", 2), "pears");
});

test("a scene's own text is the caller's, a name of the table, or no word at all", () => {
  const ru = new Tongue("ru", { Garden: "Сад", Mo: "Пн" });
  assert.equal(ru.own("Tom"), "Том");
  assert.equal(ru.own("Pibs"), "Пибы");
  assert.equal(ru.own("Garden"), "Сад");
  assert.equal(ru.own("Mo"), "Пн");
  assert.equal(ru.own("A"), "A");
  assert.equal(ru.own("12"), "12");
  assert.equal(ru.own("3 kg"), "3 кг");
  assert.throws(() => ru.own("Field"), SceneError);
  assert.equal(english.own("Field"), "Field");
  assert.equal(nameOf("Zoe")?.ru.gen, "Зои");
  assert.equal(nameOf("Zob")?.ru.nom, "Зеб");
  assert.equal(nameOf("Zogs")?.ru.gen, "Зогов");
  assert.notEqual(nameOf("Mae")?.ru.nom, nameOf("Mei")?.ru.nom);
  assert.notEqual(nameOf("Lucía")?.ru.nom, nameOf("Lucia")?.ru.nom);
  assert.equal(nameOf("constructor"), undefined);
});

test("no two names share their Russian words but the spellings of one name", () => {
  // The same name spelled in two ways, each in a released task: one name in Russian too.
  const spellings = { Oscar: "Oskar", Tomás: "Tomas" };
  for (const [one, other] of Object.entries(spellings)) assert.deepEqual(names[one], names[other]);
  const all = Object.entries({ ...names, ...creatures })
    .filter(([name]) => !Object.hasOwn(spellings, name))
    .map(([, n]) => n.ru.nom);
  assert.equal(new Set(all).size, all.length);
  for (const name of Object.values(names)) assert.match(name.ru.gen, /^[А-ЯЁ][а-яё]+$/u);
});

test("two spellings of one name are refused in one picture, and serve in two", () => {
  const table = (names: string[]) => ({
    kind: "puzzlegrid",
    rule: "match",
    cells: Array.from({ length: 3 }, () => ["", "", ""]),
    names,
    items: ["animal.cat", "animal.dog", "animal.fish"],
  });
  for (const other of ["Oscar", "Oskar"])
    assert.match(describe(table([other, "Ben", "Kim"]), { lang: "ru" }), /: Оскар, Бен, Ким\./);
  const both = table(["Oscar", "Oskar", "Kim"]);
  assert.match(describe(both), /Oscar, Oskar, Kim/);
  assert.throws(
    () => render(both, noto, { lang: "ru" }),
    /"Oskar": Оскар in ru, as "Oscar" is; give one of them another name/,
  );
  // No state is shared by calls that name no tongue: each may be of another picture.
  for (const card of ["Oscar", "Oskar"]) assert.equal(nounOf({ card }).one, "карточка «Оскар»");
});

test("a language the package does not speak is refused, and a kind without words in one", () => {
  assert.ok(isLang("ru"));
  assert.ok(!isLang("de"));
  assert.throws(() => tongueOf({ lang: "de" as "ru" }), SceneError);
  const english = kinds.find((k) => !(k.languages ?? ["en"]).includes("ru"));
  assert.ok(english, "some kind has English words alone");
  const scene = {
    kind: "balance",
    scales: [{ left: ["fruit.pear"], right: ["fruit.apple"], tilt: "left" }],
  };
  assert.match(describe(scene, { lang: "ru" }), /^Весы:/);
  assert.equal(describe(scene), describe(scene, { lang: "en" }));
  const chart = examples("chart")[0];
  assert.throws(() => describe(chart, { lang: "ru" }), SceneError);
  assert.throws(
    () => render({ kind: "choices", options: ["fruit.pear", chart] }, noto, { lang: "ru" }),
    /chart has no words in ru/,
  );
});

test("capitals alone are letters, and a thing's label or card takes its words in Russian", () => {
  const ru = new Tongue("ru");
  assert.equal(ru.own("AB"), "AB");
  assert.equal(ru.own("XYZ"), "XYZ");
  assert.throws(() => ru.own("Ab"), SceneError);
  assert.equal(ru.own("5 mm"), "5 мм");
  assert.equal(ru.own("3 dm, 1 t"), "3 дм, 1 т");
  assert.equal(wordOf({ ball: "red", label: "Tom" }, 1, "ru"), "красный шарик Том");
  assert.equal(wordOf({ card: "cat" }, 1, new Tongue("ru", { cat: "кот" })), "карточка «кот»");
  assert.throws(() => wordOf({ card: "cat" }, 1, "ru"), SceneError);
  const scene = {
    kind: "balance",
    scales: [{ left: [{ card: "Tom" }], right: [{ ball: "red", label: "Ben" }], tilt: "level" }],
  };
  const svg = render(scene, noto, { lang: "ru" }).svg;
  assert.match(svg, />Том<\/text>/);
  assert.match(svg, />Бен<\/text>/);
});

test("a check in a language lists what only that language refuses", () => {
  const scene = {
    kind: "balance",
    scales: [{ left: [{ card: "cat" }], right: ["fruit.pear"], tilt: "level" }],
  };
  assert.deepEqual(check(scene), []);
  assert.deepEqual(check(scene, { lang: "en" }), []);
  assert.deepEqual(check(scene, { lang: "ru" }), [
    '"cat": no words in ru; give them in the texts of the language',
  ]);
  assert.deepEqual(check(scene, { lang: "ru", texts: { cat: "кот" } }), []);
  assert.deepEqual(check(examples("chart")[0], { lang: "ru" }), [
    "scene.kind: chart has no words in ru",
  ]);
  assert.match(check(scene, { lang: "de" as "ru" })[0] ?? "", /^lang: must be one of en, ru/);
});

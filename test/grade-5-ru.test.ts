import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { kinds } from "../src/kinds/index.ts";
import { check, describe, render } from "../src/render.ts";
import { measureRu, numberRu, percentRu } from "../src/ru.ts";
import { drawnWords, examples, grades, latin, texts } from "./uses.ts";

const ru = { lang: "ru", texts } as const;
const phone = { ...ru, sheet: "narrow" } as const;
const own = (more: Record<string, string>) => ({ lang: "ru", texts: more }) as const;

/** The least a word may be on a phone, in pixels, and how wide the picture stands there. */
const smallest = 9;
const phoneWide = 358;

test("circle charts, tanks, shares of a bar and cuboids are drawn and said in Russian on both sheets", () => {
  for (const kind of ["pie", "tanks", "bars", "blocks"])
    for (const [i, scene] of examples(kind).entries())
      for (const say of [ru, phone]) {
        const drawn = render(scene, noto, say);
        assert.deepEqual(latin(drawn.alt), [], `${kind} ${i}`);
        assert.deepEqual(latin(drawnWords(drawn.svg).join(" ")), [], `${kind} ${i}`);
      }
});

test("the words of a circle chart, a tank and a cuboid are legible on a phone", () => {
  for (const kind of ["pie", "tanks", "blocks"])
    for (const [i, scene] of examples(kind).entries()) {
      const { svg, width } = render(scene, noto, phone);
      const sizes = [...svg.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));
      const seen = Math.min(...sizes) * Math.min(1, phoneWide / width);
      assert.ok(seen >= smallest - 0.05, `${kind} ${i}: ${seen} px`);
    }
});

test("a circle chart says its parts, slices and total in Russian", () => {
  const said = (i: number) => describe(examples("pie")[i], ru);
  assert.equal(
    said(0),
    "Круговая диаграмма «Любимый спорт» разрезана от центра на 4 сектора, первый начинается сверху; по часовой стрелке: зелёный «Футбол», 40 %; синий «Плавание», 25 %; жёлтый «Теннис», 15 %; фиолетовый «Шахматы», знак вопроса.",
  );
  assert.equal(
    said(2),
    "Полоса «Продали яблок» разделена поперёк на 3 части; слева направо: красная «Красные», 45 %; зелёная «Зелёные», 30 %; жёлтая «Жёлтые», знак вопроса. Над ней справа: «Всего: 240 яблок».",
  );
  assert.match(
    said(1),
    /^Квадрат «Клумба» из 10 рядов по 10 клеток .* 36 клеток, 36 %; .* 24 клетки, 24 %;/,
  );
  assert.match(
    said(4),
    /тонкими линиями на 12 равных долек и по цвету на 3 сектора, .* без подписи/,
  );
  assert.match(said(7), /Под ней: «Всего: \? книг», вместо числа знак вопроса\.$/);
  assert.match(said(12), /^3 круговые диаграммы, рядом, слева направо\. Круговая диаграмма 1 /);
  assert.match(said(13), /62,5 %/);
});

test("a tank says its edges, water, stones, tap and drain in Russian", () => {
  const said = (i: number) => describe(examples("tanks")[i], ru);
  assert.equal(
    said(0),
    "Стеклянный бак, открытый сверху, длиной 25 сантиметров, шириной 20 сантиметров и высотой 30 сантиметров; вода в нём стоит на высоте 12 сантиметров; над ним, со стрелкой вниз в бак, серый куб с ребром 10 сантиметров.",
  );
  assert.match(
    said(1),
    /камень со знаком вопроса вместо объёма\. После: стрелка ведёт к тому же баку/,
  );
  assert.match(said(2), /12 синих шариков, каждый объёмом 25 кубических сантиметров\.$/);
  assert.match(
    said(5),
    /кран наливает в него 5 литров в минуту; через слив у дна из него уходит 2 /,
  );
  assert.match(
    said(6),
    /Изогнутая стрелка от бака A к баку B: всю воду из бака A переливают в бак B/,
  );
  assert.match(said(7), /^Закрытый стеклянный бак; на гранях .* верхняя 12 квадратных сантиметров/);
  assert.match(said(9), /повёрнутому на другую грань: теперь он длиной 30 .* знак вопроса\.$/);
  assert.match(said(11), /на высоте 10,5 сантиметра; .* зелёный шарик объёмом 20 кубических/);
  assert.match(said(16), /на дне лежат 3 камня, каждый объёмом 200 кубических сантиметров\.$/);
  const stones = {
    kind: "tanks",
    tanks: [
      { size: [20, 10, 10], water: 5, things: [{ thing: "nature.rock", stone: "?", count: 2 }] },
    ],
  };
  assert.match(describe(stones, ru), /лежат 2 камня со знаком вопроса вместо объёма каждого\.$/);
  const cubic = { kind: "tanks", tanks: [{ size: [20, 10, 10], tap: 100 }] };
  assert.match(describe(cubic, ru), /кран наливает в него 100 кубических сантиметров в минуту\.$/);
});

test("a tank writes its marks in Russian units", () => {
  const marks = (i: number) => drawnWords(render(examples("tanks")[i], noto, ru).svg);
  assert.ok(marks(0).includes("25 см"));
  assert.ok(marks(2).some((w) => w.includes("25 см³")));
  assert.ok(marks(7).includes("20 см²"));
  assert.ok(marks(10).includes("2,5 л/мин"), marks(10).join("|"));
});

test("a total asked keeps its unit in Russian, and a small thing by a long tank is drawn on a phone", () => {
  const asked = (unit: string) => ({
    kind: "pie",
    unit,
    charts: [
      {
        total: 40,
        writeTotal: "ask",
        parts: [
          { share: "1/2", color: "red", write: "count" },
          { share: "1/2", color: "blue", write: "count" },
        ],
      },
    ],
  });
  for (const [unit, written] of [
    ["m", "м"],
    ["kg", "кг"],
  ] as const)
    assert.match(describe(asked(unit), ru), new RegExp(`«Всего: \\? ${written}»`));
  const small = {
    kind: "tanks",
    tanks: [{ size: [80, 40, 20], water: 18, things: [{ block: [2, 2, 2], count: 2 }] }],
  };
  assert.deepEqual(check(small), []);
  assert.deepEqual(check(small, { sheet: "narrow" }), []);
});

test("words of another language that leave a chart or a tank no room are refused there alone", () => {
  const long = "Очень длинное название части";
  const chart = {
    kind: "pie",
    charts: [
      {
        parts: [
          { share: "1/2", color: "red", label: "A half" },
          { share: "1/2", color: "blue", label: "The rest" },
        ],
      },
    ],
  };
  assert.deepEqual(check(chart), []);
  const [refusal] = check(chart, own({ "A half": long.repeat(3), "The rest": long.repeat(3) }));
  assert.ok(refusal, "a key wider than the picture");
  const square = {
    kind: "pie",
    style: "square",
    charts: [
      {
        parts: [
          { share: "50%", color: "red", label: "Red" },
          { share: "50%", color: "blue", label: "Blue" },
        ],
      },
    ],
  };
  const bar = { ...square, style: "bar" };
  const wider = own({ Red: long.repeat(3), Blue: "Синий" });
  for (const sheet of ["wide", "narrow"] as const) {
    assert.match(
      check(square, { ...wider, sheet })[0]!,
      /^charts: the square and its key would be \d+ px wide, more than 640;/,
    );
    assert.match(check(bar, { ...wider, sheet })[0]!, /^charts: a name of the key is wider than /);
  }
  const tank = (label: string) => ({ size: [20, 10, 10], water: 5, label });
  const two = { kind: "tanks", tanks: [tank("A"), tank("B")] };
  assert.deepEqual(check(two), []);
  assert.deepEqual(check(two, own({ A: "Бак A" })), []);
  const wide = own({ A: long.repeat(2), B: long.repeat(2) });
  assert.match(check(two, wide)[0]!, /^tanks: 2 tanks with their labels and lines are \d+ px/);
});

test("a number, a percent and a measure are written the Russian way", () => {
  assert.equal(percentRu("12.5% of 40."), "12,5 % of 40.");
  assert.equal(percentRu("?%"), "? %");
  assert.equal(numberRu(0.25), "0,25");
  assert.equal(measureRu(1, "m"), "1 метр");
  assert.equal(measureRu(2, "cm"), "2 сантиметра");
  assert.equal(measureRu(1.5, "dm"), "1,5 дециметра");
  assert.equal(measureRu(1, "m", "square"), "1 квадратный метр");
  assert.equal(measureRu(3, "cm", "cubic"), "3 кубических сантиметра");
  assert.equal(measureRu(0.5, "m", "cubic"), "0,5 кубического метра");
});

/** The scenes of grade 5, each with the name of its place in the gallery. */
const scenes = kinds.flatMap(({ kind }) => {
  const levels = grades(kind);
  return examples(kind).flatMap((scene, i) =>
    levels[i]?.grade === 5 ? [{ kind, at: `${kind} ${i}`, scene }] : [],
  );
});

// The words a code hides are its message, written in Latin letters, and no words of ours.
const hidden = /\p{Lu}{2,}/gu;

test("every grade-5 scene draws and says itself in Russian on both sheets, no English left", () => {
  assert.ok(scenes.length >= 36 * 4, `${scenes.length} scenes`);
  for (const { kind, at, scene } of scenes)
    for (const say of [ru, phone]) {
      const drawn = render(scene, noto, say);
      const own = (text: string) => (kind === "codes" ? text.replace(hidden, "") : text);
      const words = drawnWords(drawn.svg)
        .join(" ")
        .replace(/&[lg]t;/g, "");
      assert.deepEqual(latin(own(drawn.alt)), [], at);
      assert.deepEqual(latin(own(words)), [], at);
    }
});

test("every kind the ideas of grade 5 name for their pictures speaks Russian", () => {
  const named = [
    ...["balance", "bars", "bits", "blocks", "branches", "calendar", "chess", "choices", "clock"],
    ...["codes", "coins", "column", "countfig", "cubes", "cut", "die", "dotgrid", "features"],
    ...["fraction", "graph", "grid", "groups", "growth", "line", "machine", "magic", "map"],
    ...["motion", "net", "pie", "pieces", "plane", "puzzlegrid", "pyramid", "rects", "round"],
    ...["shade", "shapes", "signs", "streets", "tanks", "timeline", "tournament", "venn", "views"],
  ];
  for (const name of named)
    assert.ok(kinds.find((k) => k.kind === name)?.languages?.includes("ru"), name);
});

test("every word of a grade-5 board of chess is legible on a phone", () => {
  for (const { at, scene } of scenes.filter((s) => s.kind === "chess")) {
    const { svg, width } = render(scene, noto, phone);
    const sizes = [...svg.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));
    assert.ok(Math.min(...sizes) * Math.min(1, phoneWide / width) >= smallest, at);
  }
});

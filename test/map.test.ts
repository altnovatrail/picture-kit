import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import type { Kind } from "../src/kind.ts";
import { map } from "../src/kinds/map.ts";
import { Tongue } from "../src/lang.ts";
import { Pen, textWidth } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin, uses } from "./uses.ts";

/** checked lists the problems a kind finds in a scene. */
function checked(kind: Kind, scene: Obj): string[] {
  const problems: string[] = [];
  kind.check(scene, problems);
  return problems;
}

/** drawn checks a scene, asserts it passes, and gives its markup and size. */
function drawn(kind: Kind, scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(kind, scene), []);
  const pen = new Pen();
  const size = kind.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** parts counts the elements of a class in a picture. */
function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

const square: Obj = {
  kind: "map",
  places: [
    { id: "A", at: [0, 0], look: "place.house", label: "Ann" },
    { id: "B", at: [2, 0], look: "dot" },
    { id: "C", at: [2, 2] },
    { id: "D", at: [0, 2], look: "place.island", label: "Isle" },
  ],
  roads: [
    { from: "A", to: "B", label: "3 km" },
    { from: "B", to: "C", arrow: true },
    { from: "C", to: "D", label: "?" },
    { from: "D", to: "A" },
  ],
  route: ["A", "B", "C"],
};

test("a map draws every place and every road once", () => {
  const { svg } = drawn(map, square);
  assert.equal(parts(svg, "place"), 4);
  assert.equal(parts(svg, "road"), 4);
  assert.equal(parts(svg, "route"), 2);
  assert.equal(uses(svg, "1f3e0"), 1);
  assert.equal(uses(svg, "1f3dd"), 1);
  for (const k of [2, 5, 12]) {
    const places = Array.from({ length: k }, (_, i) => ({
      id: `P${i}`,
      at: [(i % 4) * 2, Math.floor(i / 4) * 2],
    }));
    const roads = places.slice(1).map((p, i) => ({ from: places[i]!.id, to: p.id }));
    const svg = drawn(map, { kind: "map", places, roads: roads.filter((_, i) => i % 4 !== 3) }).svg;
    assert.equal(parts(svg, "place"), k);
    assert.equal(parts(svg, "road"), roads.filter((_, i) => i % 4 !== 3).length);
  }
});

test("the examples pass and keep to their width", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/map.json"), "utf8"),
  ) as Obj[];
  assert.ok(scenes.length >= 8);
  for (const [i, s] of scenes.entries()) {
    const a = drawn(map, s);
    assert.ok(a.width <= 660, `example ${i + 1}: ${a.width} wide`);
    assert.equal(a.svg, drawn(map, structuredClone(s)).svg);
  }
});

test("roads must name known places, and every limit refuses with its path", () => {
  const with_ = (change: (s: Obj) => void): Obj => {
    const s = structuredClone(square);
    change(s);
    return s;
  };
  const roads = (s: Obj) => s.roads as Obj[];
  const places = (s: Obj) => s.places as Obj[];
  const cases: [Obj, string][] = [
    [
      with_((s) => {
        roads(s)[0]!.to = "Z";
      }),
      "roads[0].to: must name a place: A, B, C, D",
    ],
    [
      with_((s) => {
        roads(s)[1]!.from = 7;
      }),
      "roads[1].from: must name a place: A, B, C, D",
    ],
    [
      with_((s) => {
        roads(s).push({ from: "B", to: "A" });
      }),
      "roads[4]: another road joins B and A already",
    ],
    [
      with_((s) => {
        roads(s).push({ from: "B", to: "B" });
      }),
      "roads[4].to: a road joins two different places",
    ],
    [
      with_((s) => {
        places(s).push({ id: "E", at: [1, 0] });
      }),
      "roads[0]: passes over place E; move E or join through it with two roads",
    ],
    [
      with_((s) => {
        places(s).push({ id: "E", at: [2, 2] });
      }),
      "places[4].at: another place stands at 2, 2",
    ],
    [
      with_((s) => {
        places(s).push({ id: "A", at: [4, 4] });
      }),
      'places[4].id: "A" names another place too',
    ],
    [
      with_((s) => {
        places(s)[2]!.id = "Cave";
        roads(s)[1]!.to = "Cave";
        roads(s)[2]!.from = "Cave";
        s.route = undefined;
      }),
      "places[2].id: at most 3 characters",
    ],
    [
      with_((s) => {
        places(s)[2]!.label = "Cave";
      }),
      "places[2].label: at most 3 characters",
    ],
    [
      with_((s) => {
        places(s)[0]!.label = "Grandmother";
      }),
      "places[0].label: at most 10 characters",
    ],
    [
      with_((s) => {
        places(s)[0]!.at = [9, 0];
      }),
      "places[0].at[0]: must be from 0 to 8",
    ],
    [
      with_((s) => {
        places(s)[0]!.at = [0, 7];
      }),
      "places[0].at[1]: must be from 0 to 6",
    ],
    [
      with_((s) => {
        places(s)[0]!.look = "place.volcano";
      }),
      'places[0].look: "place.volcano" is not an object of the list',
    ],
    [
      with_((s) => {
        places(s)[0]!.color = "red";
      }),
      "places[0].color: only a circle has a colour",
    ],
    [
      with_((s) => {
        places(s)[2]!.color = "teal";
      }),
      "places[2].color: must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black",
    ],
    [
      with_((s) => {
        s.places = [places(s)[0]];
      }),
      "places: must hold at least 2",
    ],
    [
      with_((s) => {
        roads(s)[0]!.label = "123456 km";
      }),
      "roads[0].label: at most 8 characters",
    ],
    [
      with_((s) => {
        s.route = ["A", "C"];
      }),
      "route[1]: no road joins A and C",
    ],
    [
      with_((s) => {
        s.route = ["C", "B"];
      }),
      "route[1]: the road between C and B goes only from B",
    ],
    [
      with_((s) => {
        s.route = ["A", "Q"];
      }),
      "route[1]: must name a place",
    ],
    [
      with_((s) => {
        s.sea = "yes";
      }),
      "sea: must be true or false",
    ],
    [
      with_((s) => {
        s.rivers = [];
      }),
      "scene.rivers: not a member of this kind",
    ],
    [
      {
        kind: "map",
        places: [
          { id: "A", at: [0, 0] },
          { id: "B", at: [1, 0] },
          { id: "C", at: [8, 0] },
        ],
        roads: [{ from: "A", to: "B", label: "100 m" }],
      },
      "roads[0]: A and B stand too close for a road with a label",
    ],
  ];
  for (const [s, problem] of cases)
    assert.ok(
      checked(map, s).includes(problem),
      `${problem}\n got: ${checked(map, s).join(" | ")}`,
    );
});

test("the words name every place, road, distance and the route", () => {
  assert.equal(
    map.describe(square),
    "A map with 4 places: Ann (house), B, C, Isle (island). 4 roads: between Ann and B (3 km); from B to C, one way only; between C and Isle (?); between Isle and Ann. The highlighted way goes Ann – B – C.",
  );
});

test("labels: false leaves out the names beside dots and things, and the words keep them", () => {
  const named = drawn(map, square).svg;
  const { svg } = drawn(map, { ...square, labels: false });
  const shown = (picture: string) =>
    [...picture.matchAll(/>([^<>]+)<\/text>/g)].map((m) => m[1]).sort();
  assert.deepEqual(shown(named), ["3 km", "?", "Ann", "B", "C", "Isle"]);
  // The circle keeps the name it holds, and the roads their distances.
  assert.deepEqual(shown(svg), ["3 km", "?", "C"]);
  assert.equal(parts(svg, "place"), 4);
  assert.equal(map.describe({ ...square, labels: false }), map.describe(square));
  assert.deepEqual(drawn(map, { ...square, labels: true }).svg, named);
  assert.deepEqual(checked(map, { ...square, labels: "no" }), ["labels: must be true or false"]);
});

/** The words of the examples' own place names in Russian, as a module gives them. */
const mapTexts = {
  Start: "Старт",
  Palm: "Пальма",
  Rock: "Скала",
  Gold: "Клад",
  Anna: "Анна",
  School: "Школа",
  Cora: "Кора",
  Home: "Дом",
  Hill: "Холм",
  Camp: "Лагерь",
  Castle: "Замок",
  Rabbit: "Кролик",
  Carrot: "Морковка",
  Port: "Порт",
  Park: "Парк",
  Library: "Библиотека",
  Pond: "Пруд",
  Shop: "Магазин",
  Well: "Колодец",
  Depot: "Депо",
  Post: "Почта",
  Far: "Даль",
};

test("the words of a map in Russian name its places, its roads, their labels and the way", () => {
  const ru = new Tongue("ru", mapTexts);
  const scenes = examples("map") as Obj[];
  assert.equal(
    map.describe(scenes[0]!, ru),
    "Морская карта: 4 места — Старт (остров), Пальма (остров), Скала (остров), Клад (остров). 5 морских путей: Старт – Пальма (4 км); Старт – Скала (3 км); Пальма – Клад (5 км); Скала – Клад (7 км); Пальма – Скала (2 км).",
  );
  assert.equal(
    map.describe(scenes[3]!, ru),
    "Карта: 6 мест — 1, 2, 3, 4, 5, 6. 7 дорог: 1 – 2 (3 м); 2 – 3 (3 м); 4 – 5 (3 м); 5 – 6 (3 м); 1 – 4 (2 м); 2 – 5 (2 м); 3 – 6 (2 м). Выделенный путь: 1 – 2 – 5 – 6.",
  );
  assert.equal(
    map.describe(scenes[7]!, ru),
    "Морская карта: 5 мест — Порт (парусник), A (остров), B (остров), C (остров), D (остров). 6 морских путей: Порт → A, только в одну сторону (2 ч); A → B, только в одну сторону (1 ч); Порт → C, только в одну сторону (1 ч); C → D, только в одну сторону (3 ч); D → B, только в одну сторону (1 ч); A → D, только в одну сторону (1 ч).",
  );
  assert.match(map.describe(scenes[1]!, ru), /^Карта: 4 места — Анна \(дом\), Бен \(дом\), /);
});

test("a map draws its place names and road labels in Russian", () => {
  const svg = render(examples("map")[0], noto, { lang: "ru", texts: mapTexts }).svg;
  assert.match(svg, />Старт<\/text>/);
  assert.match(svg, />4 км<\/text>/);
  // A circle shows its name inside, in Russian too.
  const circle = render(
    {
      kind: "map",
      places: [
        { id: "A", at: [0, 0], label: "Ben" },
        { id: "B", at: [2, 0] },
      ],
      roads: [{ from: "A", to: "B" }],
    },
    noto,
    { lang: "ru" },
  ).svg;
  assert.match(circle, />Бен<\/text>/);
});

test("every example of maps has its words in Russian, in the picture and in its text", () => {
  for (const [i, scene] of examples("map").entries()) {
    const ru = render(scene, noto, { lang: "ru", texts: mapTexts });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
  }
});

test("the box beside a thing is wider for a name of wide letters, which would run over its frame", () => {
  const named = (label: string): Obj => ({
    kind: "map",
    places: [
      { id: "a", at: [0, 0], look: "nature.snowman", label },
      { id: "b", at: [2, 0] },
    ],
    roads: [{ from: "a", to: "b" }],
  });
  const boxOf = (label: string) =>
    Number(/<rect [^>]*width="([\d.]+)" height="24"/.exec(drawn(map, named(label)).svg)![1]);
  assert.equal(boxOf("Home"), Math.round((textWidth("Home", 16) + 10) * 10) / 10);
  for (const label of ["snowman", "mammoth"]) {
    assert.ok(boxOf(label) > textWidth(label, 16) + 20, `${label}: ${boxOf(label)}`);
    // The name's box stays whole within the picture.
    const { svg, width } = drawn(map, named(label));
    const box = /<rect x="([\d.]+)"[^>]*width="([\d.]+)" height="24"/.exec(svg)!;
    assert.ok(Number(box[1]) > 0 && Number(box[1]) + Number(box[2]) < width);
  }
});

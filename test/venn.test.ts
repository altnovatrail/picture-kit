import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { venn } from "../src/kinds/venn.ts";
import { Tongue } from "../src/lang.ts";
import { objects } from "../src/objects.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { check, render } from "../src/render.ts";
import { drawnWords, examples, latin, uses } from "./uses.ts";

function problems(scene: Obj): string[] {
  const out: string[] = [];
  venn.check(scene, out);
  return out;
}

function draw(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(problems(scene), []);
  const pen = new Pen();
  const size = venn.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

type Circle = { x: number; y: number; r: number };

function circles(svg: string): Circle[] {
  return [
    ...svg.matchAll(
      /<circle cx="([\d.-]+)" cy="([\d.-]+)" r="([\d.]+)" fill="none" stroke="[^"]+" stroke-width="[^"]+" class="set"/g,
    ),
  ].map((m) => ({ x: Number(m[1]), y: Number(m[2]), r: Number(m[3]) }));
}

/** placed reads every emoji a picture places: its box. */
function placed(svg: string): { code: string; x: number; y: number; s: number }[] {
  return [
    ...svg.matchAll(/<use href="#e([0-9a-f_]+)" x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)"/g),
  ].map((m) => ({ code: m[1]!, x: Number(m[2]), y: Number(m[3]), s: Number(m[4]) }));
}

/** insideOnly tells whether a box lies whole inside exactly the circles of a set, clear of every line. */
function insideOnly(
  box: { x: number; y: number; s: number },
  all: readonly Circle[],
  sets: readonly number[],
): boolean {
  return all.every((c, i) => {
    const corners = [
      [box.x, box.y],
      [box.x + box.s, box.y],
      [box.x, box.y + box.s],
      [box.x + box.s, box.y + box.s],
    ];
    if (sets.includes(i + 1))
      return corners.every(([x, y]) => Math.hypot(x! - c.x, y! - c.y) < c.r);
    const nx = Math.min(Math.max(c.x, box.x), box.x + box.s);
    const ny = Math.min(Math.max(c.y, box.y), box.y + box.s);
    return Math.hypot(nx - c.x, ny - c.y) > c.r;
  });
}

const code = (id: string) => objects[id]!.code;

test("each part holds exactly its things, each whole inside it and clear of every line", () => {
  const scene = {
    kind: "venn",
    sets: [
      { label: "cat", color: "orange" },
      { label: "dog", color: "blue" },
    ],
    regions: [
      {
        in: [1],
        things: ["person.girl", "person.girl", "person.girl", "person.girl", "person.girl"],
      },
      { in: [1, 2], things: ["person.boy", "person.boy", "person.boy"] },
      { in: [2], things: ["person.baby", "person.baby", "person.baby", "person.baby"] },
    ],
  };
  const { svg } = draw(scene);
  const all = circles(svg);
  assert.equal(all.length, 2);
  const items = placed(svg);
  assert.equal(uses(svg, code("person.girl")), 5);
  assert.equal(uses(svg, code("person.boy")), 3);
  assert.equal(uses(svg, code("person.baby")), 4);
  for (const item of items) {
    const sets =
      item.code === code("person.girl") ? [1] : item.code === code("person.boy") ? [1, 2] : [2];
    assert.ok(insideOnly(item, all, sets), `${item.code} at ${item.x}, ${item.y}`);
  }
  for (const [i, a] of items.entries())
    for (const b of items.slice(i + 1))
      assert.ok(
        Math.abs(a.x - b.x) >= a.s || Math.abs(a.y - b.y) >= a.s,
        `two things overlap at ${a.x}, ${a.y}`,
      );
  assert.equal(
    venn.describe(scene),
    'A diagram of 2 circles: an orange circle "cat" and a blue circle "dog", overlapping. In "cat" but outside "dog": 5 girls. In both "cat" and "dog": 3 boys. In "dog" but outside "cat": 4 babies.',
  );
});

test("three overlapping circles hold their numbers, and the asked part only a question mark", () => {
  const counts = [
    [[1], 4],
    [[1, 2], 2],
    [[2], 3],
    [[1, 3], 1],
    [[2, 3], 6],
    [[3], 5],
    [[], 7],
  ] as const;
  const scene = {
    kind: "venn",
    box: "Class 4A",
    sets: [{ label: "football" }, { label: "chess" }, { label: "swimming" }],
    regions: [
      ...counts.map(([sets, count]) => ({ in: [...sets], count })),
      { in: [1, 2, 3], ask: true },
    ],
  };
  const { svg } = draw(scene);
  assert.equal(circles(svg).length, 3);
  for (const [, count] of counts)
    assert.equal(svg.split(`>${count}</text>`).length - 1, 1, `${count}`);
  assert.equal(svg.split('stroke-dasharray="5 4"').length - 1, 1);
  assert.equal(svg.split('class="box"').length - 1, 1);
  assert.ok(svg.includes(">Class 4A</text>"));
  const words = venn.describe(scene);
  assert.match(words, /in a box labelled "Class 4A"/);
  assert.match(words, /In "football" and "chess" but outside "swimming": the number 2\./);
  assert.match(words, /In all three circles: a question mark\./);
  assert.match(words, /Outside every circle, in the box: the number 7\./);
});

test("texts are written once each, and what stands outside every circle stands in the box", () => {
  const scene = {
    kind: "venn",
    box: true,
    sets: [{ label: "even" }, { label: "more than 10" }],
    regions: [
      { in: [1], texts: ["2", "4", "6", "8"] },
      { in: [1, 2], texts: ["12", "14", { ask: true }] },
      { in: [], things: ["toy.kite", "toy.kite", "toy.robot"] },
    ],
  };
  const { svg } = draw(scene);
  for (const t of ["2", "4", "6", "8", "12", "14"])
    assert.equal(svg.split(`>${t}</text>`).length - 1, 1, t);
  assert.equal(svg.split('stroke-dasharray="5 4"').length - 1, 1);
  const box = /<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="([\d.]+)" rx="16"/.exec(
    svg,
  )!;
  const [bx, by, bw, bh] = [1, 2, 3, 4].map((i) => Number(box[i]));
  const all = circles(svg);
  const outside = placed(svg);
  assert.equal(outside.length, 3);
  for (const item of outside) {
    assert.ok(insideOnly(item, all, []));
    assert.ok(
      item.x > bx! && item.y > by! && item.x + item.s < bx! + bw! && item.y + item.s < by! + bh!,
    );
  }
  assert.match(
    venn.describe(scene),
    /In both "even" and "more than 10": 12, 14 and a question mark\./,
  );
  assert.match(venn.describe(scene), /Outside every circle, in the box: 2 kites and 1 robot\./);
});

test("each layout places its circles as it says", () => {
  const sets3 = [{ label: "a" }, { label: "b" }, { label: "c" }];
  const sets2 = sets3.slice(0, 2);
  const apart = (a: Circle, b: Circle) => Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r;
  const within = (a: Circle, b: Circle) => Math.hypot(a.x - b.x, a.y - b.y) + b.r < a.r;
  const meet = (a: Circle, b: Circle) => !apart(a, b) && !within(a, b) && !within(b, a);
  const of = (scene: Obj) => circles(draw(scene).svg);
  const [o1, o2] = of({ kind: "venn", sets: sets2 }) as [Circle, Circle];
  assert.ok(meet(o1, o2));
  const [i1, i2] = of({ kind: "venn", layout: "inside", sets: sets2 }) as [Circle, Circle];
  assert.ok(within(i1, i2));
  const [a1, a2] = of({ kind: "venn", layout: "apart", sets: sets2 }) as [Circle, Circle];
  assert.ok(apart(a1, a2));
  const [c1, c2, c3] = of({ kind: "venn", layout: "chain", sets: sets3 }) as [
    Circle,
    Circle,
    Circle,
  ];
  assert.ok(meet(c1, c2) && meet(c2, c3) && apart(c1, c3));
  const [n1, n2, n3] = of({ kind: "venn", layout: "nested", sets: sets3 }) as [
    Circle,
    Circle,
    Circle,
  ];
  assert.ok(within(n1, n2) && within(n2, n3));
  const [s1, s2, s3] = of({ kind: "venn", layout: "inside", sets: sets3 }) as [
    Circle,
    Circle,
    Circle,
  ];
  assert.ok(within(s1, s2) && within(s1, s3) && apart(s2, s3));
  const [t1, t2, t3] = of({ kind: "venn", sets: sets3 }) as [Circle, Circle, Circle];
  assert.ok(meet(t1, t2) && meet(t2, t3) && meet(t1, t3));
  const [p1, p2, p3] = of({ kind: "venn", layout: "apart", sets: sets3 }) as [
    Circle,
    Circle,
    Circle,
  ];
  assert.ok(apart(p1, p2) && apart(p2, p3) && apart(p1, p3));
  assert.match(
    venn.describe({ kind: "venn", layout: "nested", sets: sets3 }),
    /a blue circle "a"; inside it a yellow circle "b"; and inside that a red circle "c"\. Every part is empty\./,
  );
});

test("a full part says how many it holds at most", () => {
  const many = Array.from({ length: 12 }, () => "fruit.cherries");
  const found = problems({
    kind: "venn",
    layout: "chain",
    sets: [{ label: "a" }, { label: "b" }, { label: "c" }],
    regions: [{ in: [1, 2], things: many }],
  });
  assert.equal(found.length, 1);
  assert.match(
    found[0]!,
    /^regions\[0\]\.things: 12 do not fit in that part; it holds at most \d+/,
  );
});

test("each limit refuses with its path", () => {
  const two = [{ label: "a" }, { label: "b" }];
  const cases: [Obj, string][] = [
    [{ kind: "venn", sets: [] }, "sets: must hold at least 1"],
    [{ kind: "venn", sets: [...two, ...two] }, "sets: must hold at most 3"],
    [{ kind: "venn", sets: ["a", "b"] }, "sets[0]: must be a set"],
    [
      { kind: "venn", sets: [{ label: "abcdefghijklmnopq" }, two[1]] },
      "sets[0].label: at most 16 characters",
    ],
    [
      { kind: "venn", sets: [{ label: "a", thing: "fruit.durian" }, two[1]] },
      'sets[0].thing: "fruit.durian"',
    ],
    [
      { kind: "venn", sets: [{ label: "a", color: "teal" }, two[1]] },
      "sets[0].color: must be a colour",
    ],
    [
      {
        kind: "venn",
        sets: [
          { label: "a", color: "red" },
          { label: "b", color: "red" },
        ],
      },
      "sets[1].color: each circle has a colour of its own",
    ],
    [
      { kind: "venn", sets: [{ label: "a", size: 2 }, two[1]] },
      "sets[0].size: not a member of this kind",
    ],
    [{ kind: "venn", layout: "inside", sets: [two[0]] }, "layout: a single circle has no layout"],
    [
      { kind: "venn", layout: "chain", sets: two },
      "layout: with 2 sets it must be one of overlap, inside, apart",
    ],
    [
      { kind: "venn", layout: "spiral", sets: two },
      "layout: must be one of overlap, inside, apart, chain, nested",
    ],
    [{ kind: "venn", box: "a very long box label", sets: two }, "box: at most 16 characters"],
    [{ kind: "venn", box: false, sets: two }, "box: must be a text"],
    [{ kind: "venn", sets: two, regions: [] }, "regions: must hold at least 1"],
    [
      { kind: "venn", sets: two, regions: [{ in: [1] }] },
      "regions[0]: holds exactly one of count, texts, things and ask",
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [1], count: 2, ask: true }] },
      "regions[0]: holds exactly one of count, texts, things and ask, not count and ask",
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [3], count: 2 }] },
      "regions[0].in[0]: must be from 1 to 2",
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [1, 1], count: 2 }] },
      "regions[0].in: names a set twice",
    ],
    [
      { kind: "venn", layout: "apart", sets: two, regions: [{ in: [1, 2], count: 2 }] },
      "regions[0].in: the picture has no part inside exactly the sets 1 and 2",
    ],
    [
      { kind: "venn", layout: "inside", sets: two, regions: [{ in: [2], count: 2 }] },
      "regions[0].in: the picture has no part inside exactly the sets 2",
    ],
    [
      {
        kind: "venn",
        sets: two,
        regions: [
          { in: [2, 1], count: 2 },
          { in: [1, 2], count: 3 },
        ],
      },
      "regions[1].in: names the same part as an earlier one",
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [1], count: 10001 }] },
      "regions[0].count: must be from 0 to 10000",
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [1], ask: false }] },
      "regions[0].ask: must be true",
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [1], texts: ["123456"] }] },
      "regions[0].texts[0]: at most 5 characters",
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [1], texts: ["?"] }] },
      'regions[0].texts[0]: write {"ask": true}',
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [1], texts: [{ ask: true, n: 1 }] }] },
      'regions[0].texts[0]: must be a text or {"ask": true}',
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [1], things: ["fruit.durian"] }] },
      'regions[0].things[0]: "fruit.durian"',
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [1], things: [{ empty: true }] }] },
      "regions[0].things[0]: an empty place is not drawn",
    ],
    [
      {
        kind: "venn",
        sets: two,
        regions: [{ in: [1], things: Array.from({ length: 13 }, () => "toy.kite") }],
      },
      "regions[0].things: must hold at most 12",
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [], count: 3 }] },
      "regions[0]: what stands outside every circle needs the box",
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [1], count: 1, size: 2 }] },
      "regions[0].size: not a member of this kind",
    ],
    [{ kind: "venn", sets: two, title: "x" }, "scene.title: not a member of this kind"],
  ];
  for (const [scene, problem] of cases) {
    const found = problems(scene);
    assert.ok(
      found.some((p) => p.startsWith(problem)),
      `${JSON.stringify(scene)}: expected "${problem}", got ${JSON.stringify(found)}`,
    );
  }
});

test("every example passes check, keeps within 640 pixels, and gives the same bytes twice", () => {
  const read = (folder: string) =>
    JSON.parse(
      readFileSync(resolve(import.meta.dirname, `../examples/${folder}/venn.json`), "utf8"),
    ) as Obj[];
  const scenes = read("scenes");
  const grades = read("grades");
  assert.equal(scenes.length, 35);
  assert.equal(grades.length, scenes.length);
  for (const [i, scene] of scenes.entries()) {
    const { svg, width } = draw(scene);
    assert.ok(width <= 640, `example ${i + 1}: ${width} wide`);
    assert.equal(svg, draw(structuredClone(scene)).svg, `example ${i + 1}`);
    assert.ok(venn.describe(scene).length > 40);
    const g = grades[i]!;
    assert.ok(Number.isInteger(g.grade) && (g.grade as number) >= 1 && (g.grade as number) <= 6);
    assert.ok(String(g.why).split(" ").length <= 12, `grade ${i + 1}: why too long`);
  }
});

test("the words of diagrams in Russian: circles, their layout, each part and what it holds", () => {
  const texts = { "has a pet": "есть питомец", class: "класс", yes: "да" };
  const ru = new Tongue("ru", texts);
  const cases: [Obj, string, string[]][] = [
    [
      {
        kind: "venn",
        layout: "apart",
        sets: [{ label: "Tom" }, { label: "Ann" }, { color: "green" }],
        regions: [
          { in: [1], count: 3 },
          { in: [3], texts: ["yes", { ask: true }] },
        ],
      },
      "Диаграмма из трёх кругов: синий круг «Том», жёлтый круг «Энн» и зелёный круг, они стоят отдельно друг от друга. В круге «Том», но вне круга «Энн» и вне зелёного круга: число 3. В зелёном круге, но вне круга «Том» и вне круга «Энн»: да и знак вопроса. Остальные части пустые.",
      ["3", "да", "?", "Том", "Энн"],
    ],
    [
      {
        kind: "venn",
        layout: "inside",
        box: "class",
        sets: [
          { label: "has a pet", color: "green" },
          { thing: "animal.cat", color: "orange" },
        ],
        regions: [
          { in: [1, 2], count: 4 },
          { in: [], things: ["animal.dog", "animal.dog", "fruit.pear"] },
        ],
      },
      "Диаграмма из двух кругов в рамке с надписью «класс»: зелёный круг «есть питомец», а внутри него оранжевый круг с картинкой (кошка). И в круге «есть питомец», и в оранжевом круге: число 4. Вне всех кругов, в рамке: 2 собаки и 1 груша. Остальные части пустые.",
      ["4", "есть питомец", "класс"],
    ],
    [
      {
        kind: "venn",
        layout: "nested",
        sets: [{}, {}, {}],
        regions: [{ in: [1, 2, 3], ask: true }],
      },
      "Диаграмма из трёх кругов: синий круг; внутри него жёлтый круг, а внутри второго красный круг. Во всех трёх кругах: знак вопроса. Остальные части пустые.",
      ["?"],
    ],
    [
      {
        kind: "venn",
        sets: [{ label: "Tom" }],
        regions: [
          {
            in: [1],
            things: [
              { shape: "star", color: "red" },
              { shape: "star", color: "red" },
            ],
          },
        ],
      },
      "Диаграмма из одного круга: синий круг «Том». В круге «Том»: 2 красные звезды.",
      ["Том"],
    ],
  ];
  for (const [scene, words, drawnRu] of cases) {
    assert.deepEqual(problems(scene), []);
    assert.equal(venn.describe(scene, ru), words);
    const picture = render(scene, noto, { lang: "ru", texts });
    assert.equal(picture.alt, words);
    assert.deepEqual(drawnWords(picture.svg), drawnRu);
  }
  // A text with no Russian given is refused, so that a picture never mixes two languages.
  assert.throws(
    () => render(cases[1]![0], noto, { lang: "ru" }),
    /"has a pet": no words in ru; give them in the texts of the language/,
  );
  // Russian words are measured as English ones are: labels that touch, texts that do not fit in
  // their part and a picture wider than 640 are refused in Russian alone.
  const long = "очень длинная надпись, очень длинная надпись";
  const refused: [Obj, Record<string, string>, string][] = [
    [
      { kind: "venn", sets: [{ label: "ab" }, { label: "cd" }] },
      { ab: long, cd: long },
      "sets: the labels of the circles touch one another; shorten them",
    ],
    [
      {
        kind: "venn",
        sets: [{ label: "x" }, { label: "y" }],
        regions: [{ in: [1, 2], texts: ["ab", "ab", "ab", "ab", "ab", "ab"] }],
      },
      { ab: "длинное", x: "икс", y: "игрек" },
      "regions[0].texts: 6 do not fit in that part; it holds at most 1: give fewer, or shorter texts",
    ],
    [
      { kind: "venn", box: "ab", sets: [{}] },
      { ab: long + long },
      "sets: the picture is 814 wide in ru, wider than 640; shorten the labels",
    ],
  ];
  for (const [scene, given, problem] of refused) {
    assert.deepEqual(problems(scene), []);
    assert.deepEqual(check(scene, { lang: "ru", texts: given }), [problem]);
  }
});

test("every example of venn has its words in Russian, in the picture and in its text", () => {
  const texts: Record<string, string> = {
    animals: "животные",
    flies: "летает",
    swims: "плавает",
    cat: "кошка",
    dog: "собака",
    "a sister": "есть сестра",
    "a brother": "есть брат",
    "Class 2B": "Класс 2Б",
    even: "чётные",
    "more than 10": "больше 10",
    "numbers 1 to 20": "числа от 1 до 20",
    birds: "птицы",
    red: "красные",
    round: "круглые",
    blue: "синие",
    football: "футбол",
    chess: "шахматы",
    swimming: "плавание",
    "Class 4A": "Класс 4А",
    "has corners": "есть углы",
    "3 corners": "3 угла",
    "4 corners": "4 угла",
    "×3 table": "делятся на 3",
    "×5 table": "делятся на 5",
    "1 to 30": "от 1 до 30",
    "can swim": "умеет плавать",
    "can dive": "умеет нырять",
    "won a medal": "есть медаль",
    "30 pupils": "30 учеников",
    "has letter a": "есть буква а",
    "has letter e": "есть буква е",
    words: "слова",
    map: "мак",
    hand: "рука",
    cake: "река",
    sea: "мера",
    late: "тема",
    bee: "лес",
    tree: "мел",
    lamb: "пень",
    pen: "сеть",
    sun: "сок",
    milk: "кот",
    "chess: 14": "шахматы: 14",
    "art: 10": "рисование: 10",
    "Class 3B": "Класс 3Б",
    "apples: 16": "яблоки: 16",
    "pears: 14": "груши: 14",
    "25 pupils": "25 учеников",
    "has a pet": "есть питомец",
    "a cat": "кошка",
    "a dog": "собака",
    "32 pupils": "32 ученика",
    odd: "нечётные",
    "1 to 15": "от 1 до 15",
    "cinema: 17": "кино: 17",
    "theatre: 12": "театр: 12",
    "English: 14": "английский: 14",
    "French: 11": "французский: 11",
    "German: 8": "немецкий: 8",
    "numbers 1 to 7": "числа от 1 до 7",
    prime: "простые",
    numbers: "числа",
    "chess: 1/2": "шахматы: 1/2",
    "cards: 1/3": "карты: 1/3",
    "the class": "класс",
    squares: "квадраты",
    cubes: "кубы",
    "1 to 100": "от 1 до 100",
    "chess: 10": "шахматы: 10",
    "art: 12": "рисование: 12",
    "drama: 11": "театр: 11",
    "26 pupils": "26 учеников",
    "English: 70%": "английский: 70%",
    "German: 50%": "немецкий: 50%",
    "divides 24": "делители 24",
    "divides 36": "делители 36",
    "football: 12": "футбол: 12",
    "running: 11": "бег: 11",
    "28 pupils": "28 учеников",
    "dance: 19": "танцы: 19",
    "art: 17": "рисование: 17",
    "music: 16": "музыка: 16",
    swim: "плавает",
    run: "бегает",
    "more than 50": "больше 50",
    "ends in 5": "кончается на 5",
    circles: "круги",
    "shared by 3": "делится на 3",
    "shared by 4": "делится на 4",
    "shared by 5": "делится на 5",
    "shared by 9": "делится на 9",
    "shared by 11": "делится на 11",
    "chess: 27": "шахматы: 27",
    "music: 25": "музыка: 25",
    "swim: 23": "плавание: 23",
    "60 pupils": "60 учеников",
  };
  for (const [i, scene] of examples("venn").entries()) {
    const ru = render(scene, noto, { lang: "ru", texts });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
    assert.ok(ru.width <= 640, `example ${i + 1}: ${ru.width} wide`);
  }
  const ru = (i: number) => render(examples("venn")[i], noto, { lang: "ru", texts }).alt;
  assert.match(ru(6), / в ряд; средний круг пересекается с каждым из двух других, /);
  assert.match(ru(18), /: синий круг, жёлтый круг и красный круг; /);
  assert.match(ru(18), / В жёлтом круге и в красном круге, но вне синего круга: знак вопроса\./);
});

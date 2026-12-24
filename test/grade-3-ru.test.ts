import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { ruleNames } from "../src/kinds/growth.ts";
import { check, describe, render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

const ru = { lang: "ru" } as const;
const folder = resolve(import.meta.dirname, "../examples/grades");
const grades = (kind: string): { grade: number }[] =>
  JSON.parse(readFileSync(resolve(folder, `${kind}.json`), "utf8"));

// A scene's own words are the module's to translate, as these.
const texts: Record<string, string> = {
  Ribbon: "Лента",
  Crayon: "Мелок",
  Pencil: "Карандаш",
  Lee: "Ли",
  Red: "Красные",
  Blue: "Синие",
  Green: "Зелёные",
  "Jar A": "Банка A",
  "Jar B": "Банка B",
  Money: "Деньги",
  rest: "остаток",
  Mum: "Мама",
  Son: "Сын",
  "3 pens": "3 ручки",
  "2 rulers": "2 линейки",
  red: "красный",
  blue: "синий",
  green: "зелёный",
  white: "белый",
  yellow: "жёлтый",
  Lions: "Львы",
  Penguins: "Пингвины",
  Parrots: "Попугаи",
  Monkeys: "Обезьяны",
  Owls: "Совы",
  Giraffes: "Жирафы",
  Chess: "Шахматы",
  Art: "Рисование",
  Music: "Музыка",
  Football: "Футбол",
  Wake: "Подъём",
  Wash: "Умыться",
  Dress: "Одеться",
  Eat: "Поесть",
  Pack: "Собрать",
  Shop: "Купить",
  Cook: "Сварить",
  Lay: "Накрыть",
  Cat: "Кэт",
  Game: "Игра",
  Maths: "Счёт",
  Reading: "Чтение",
  Science: "Опыты",
  History: "История",
  Mix: "Смешать",
  Bake: "Испечь",
  Whip: "Взбить",
  Ice: "Украсить",
  Puppets: "Куклы",
  Magic: "Фокусы",
  Kites: "Змеи",
  Robots: "Роботы",
  Bus: "Автобус",
  "Bus 1": "Автобус 1",
  "Bus 2": "Автобус 2",
  "Bus 3": "Автобус 3",
  "Red line": "Красный",
  "Blue line": "Синий",
  Ferry: "Паром",
  Saw: "Пилить",
  Sand: "Тереть",
  Paint: "Красить",
  Cut: "Резать",
  Sign: "Писать",
  Read: "Читать",
  Notes: "Записать",
  Draw: "Рисовать",
  Glue: "Клеить",
  Show: "Показать",
  Plan: "План",
  Dig: "Копать",
  Walls: "Стены",
  Wood: "Доски",
  Roof: "Крыша",
  Film: "Фильм",
  "Room 1": "Класс 1",
  "Room 2": "Класс 2",
  "Room 3": "Класс 3",
  Lunch: "Обед",
  start: "начало",
  end: "конец",
  coins: "монеты",
  Anna: "Анна",
  bottom: "низ",
  "These are Zogs": "Это зоги",
  "These are not Zogs": "Это не зоги",
  "Which is a Zog?": "Кто из них зог?",
  Start: "Старт",
  Palm: "Пальма",
  Rock: "Скала",
  Gold: "Клад",
  Home: "Дом",
  Hill: "Холм",
  Camp: "Лагерь",
  Castle: "Замок",
  Park: "Парк",
  Pond: "Пруд",
  Xia: "Ся",
  Zed: "Зед",
  fish: "рыба",
  cat: "кот",
  even: "чётные",
  "more than 10": "больше 10",
  "numbers 1 to 20": "числа от 1 до 20",
  "has corners": "есть углы",
  "3 corners": "3 угла",
  "4 corners": "4 угла",
  "has letter a": "есть буква а",
  "has letter e": "есть буква е",
  words: "слова",
  map: "карта",
  hand: "рука",
  cake: "торт",
  sea: "море",
  late: "лето",
  bee: "пчела",
  tree: "ель",
  lamb: "ягнёнок",
  pen: "перо",
  dog: "пёс",
  sun: "солнце",
  milk: "молоко",
  "chess: 14": "шахматы: 14",
  "art: 10": "рисование: 10",
  "Class 3B": "3 «Б»",
};

test("every grade-3 scene draws and says itself in Russian, no English left", () => {
  let count = 0;
  for (const file of readdirSync(folder)) {
    const kind = file.slice(0, -".json".length);
    const levels = grades(kind);
    for (const [i, scene] of examples(kind).entries()) {
      if (levels[i]?.grade !== 3) continue;
      const drawn = render(scene, noto, { lang: "ru", texts });
      // The words a code hides are its message, written in Latin letters, and no words of ours.
      const own = kind === "codes" ? ["CAT", "DOG", "SUN", "BUS"] : [];
      const words = drawnWords(drawn.svg)
        .join(" ")
        .replace(/&[lg]t;/g, "");
      assert.deepEqual(latin(drawn.alt, own), [], `${kind} ${i}`);
      assert.deepEqual(latin(words, own), [], `${kind} ${i}`);
      count++;
    }
  }
  assert.ok(count >= 33 * 4, `${count} scenes`);
});

test("every example of bars, growth and timeline has its words in Russian and keeps its width", () => {
  for (const kind of ["bars", "growth", "timeline"]) {
    for (const [i, scene] of examples(kind).entries()) {
      const drawn = render(scene, noto, { lang: "ru", texts });
      assert.deepEqual(latin(drawn.alt), [], `${kind} ${i}`);
      assert.deepEqual(latin(drawnWords(drawn.svg).join(" ")), [], `${kind} ${i}`);
      assert.ok(drawn.width <= 640, `${kind} ${i}: ${drawn.width} wide`);
      // The English of a kind that now speaks two languages has not changed its shape.
      assert.notEqual(drawn.alt, describe(scene), `${kind} ${i}`);
    }
  }
});

test("a bar model says its bars, braces, lines and moves in Russian", () => {
  const bars = examples("bars");
  const said = (i: number) => describe(bars[i], { lang: "ru", texts });
  assert.equal(
    said(4),
    "Схема в масштабе: 2 полоски одна под другой, начинаются у левого края. Полоска «Энн» синяя, по порядку: часть без подписи и часть с подписью 7. Полоска «Бен» оранжевая: часть с подписью 18. Скобка справа охватывает вместе полоску «Энн» и полоску «Бен» и показывает знак вопроса. Пунктирная линия показывает, что конец первой части полоски «Энн» и конец полоски «Бен» стоят точно друг под другом.",
  );
  assert.equal(
    said(6),
    "Схема из полосок в двух рисунках, «Было» и «Стало», в одном масштабе; полоски лежат одна под другой и начинаются у левого края. Было: 2 полоски. Полоска «Энн» синяя: часть с подписью 52. Полоска «Бен» оранжевая: часть с подписью 20. Затем из полоски «Энн» в полоску «Бен» переходит 9. Стало: 2 полоски. Полоска «Энн» синяя: часть без подписи. Полоска «Бен» оранжевая: часть без подписи. Скобка снизу идёт от конца полоски «Бен» до конца полоски «Энн» и показывает знак вопроса.",
  );
  assert.equal(
    said(21),
    "Схема из одной полоски, части нарисованы в масштабе. Полоска серая: 4 части без подписи. На ней отмечены точки: A в начале, B после первой части, C после второй части, D после третьей части и E в конце. Скобка сверху охватывает вторую и третью части полоски и показывает знак вопроса. Скобка сверху охватывает части полоски с первой по третью и показывает 15 км. Скобка снизу охватывает части полоски со второй по четвёртую и показывает 17 км. Скобка снизу охватывает всю полоску и показывает 22 км.",
  );
  // Beside its thing, adding and taking away, a decimal comma, a part that is not there, a shift.
  assert.match(said(1), /Полоска «Энн» \(рядом девочка\) синяя: часть с подписью 45\./);
  assert.match(
    said(9),
    /Затем из полоски «Банка A» убирают 12 и в полоску «Банка B» добавляют 8\./,
  );
  assert.match(said(22), /показывает £0,45\..* показывает £8,10\.$/);
  assert.match(said(14), /пунктирная часть с подписью 3 \(в полоске её нет\)/);
  assert.match(said(11), /«Синие» синяя, начинается правее левого края: часть с подписью 25 см/);
  assert.match(said(8), /Полоска «Зелёные» зелёная: 3 равные доли\./);
  const drawn = drawnWords(render(bars[6], noto, ru).svg);
  assert.ok(drawn.includes("Было") && drawn.includes("Стало"), drawn.join(" | "));
  assert.ok(drawnWords(render(bars[22], noto, { lang: "ru", texts }).svg).includes("£8,10"));
});

test("growing figures say each stage in Russian, every rule by its own shape", () => {
  const second: Record<string, string> = {
    "dot-squares": "4 точки, квадрат: 2 ряда по 2 точки",
    "dot-rectangles": "6 точек, 2 ряда по 3 точки",
    "dot-triangles": "3 точки, треугольник из рядов по 1 и 2 точки",
    "dot-frames": "8 точек, контур квадрата, по 3 точки вдоль каждой стороны",
    "dot-crosses": "9 точек, крест: точка в середине и по 2 точки на каждом из четырёх концов",
    "dot-hexagons": "7 точек, шестиугольник, заполненный точками, по 2 точки вдоль каждой стороны",
    "dot-pentagons": "5 точек, пятиугольник из 5 точек, по 2 точки вдоль каждой стороны",
    "dot-ells": "5 точек, уголок: две стороны по 3 точки, точка в углу у них общая",
    "stick-squares": "7 спичек, ряд из 2 квадратов",
    "stick-triangles": "5 спичек, ряд из 2 треугольников, вершиной то вверх, то вниз",
    "stick-grids": "12 спичек, сетка: 2 ряда по 2 квадрата",
    "stick-ladders": "12 спичек, два ряда по 2 квадрата, один на другом",
    "stick-stairs": "10 спичек, лесенка из квадратов, столбики высотой слева направо 2 и 1 квадрат",
    "stick-big-triangles":
      "9 спичек, треугольник из маленьких треугольников, по 2 спички вдоль каждой стороны",
    "stick-hexagons": "11 спичек, ряд из 2 шестиугольников",
    "stick-rhombi": "16 спичек, ромб из маленьких треугольников, по 2 спички вдоль каждой стороны",
    "tile-squares": "4 плитки, квадрат: 2 ряда по 2 плитки",
    "tile-borders":
      "16 плиток, квадрат: 4 ряда по 4 плитки; в середине квадрат из белых плиток, 2 ряда по 2 плитки, вокруг рамка — 12 синих плиток",
    "tile-stairs": "3 плитки, лесенка из столбиков по 1 и 2 плитки",
    "tile-crosses": "9 плиток, крест: плитка в середине и по 2 плитки на каждом из четырёх концов",
    "tile-pyramids": "4 плитки, ряды по 1 и 3 плитки, каждый над серединой следующего",
    "tile-ells": "5 плиток, уголок: две стороны по 3 плитки, плитка в углу у них общая",
    "tile-rectangles": "6 плиток, 2 ряда по 3 плитки",
    "card-houses":
      "7 карт, карточный домик в 2 этажа, на этажах снизу вверх 2 и 1 пара прислонённых друг к другу карт, и на каждом этаже, кроме верхнего, карты лежат плашмя",
  };
  assert.deepEqual(Object.keys(second).sort(), [...ruleNames].sort());
  for (const rule of ruleNames) {
    const color = rule.startsWith("stick") ? {} : { color: "blue" };
    const said = describe({ kind: "growth", rule, stages: [1, 2, 3], ...color }, ru);
    assert.deepEqual(latin(said), [], rule);
    assert.ok(said.includes(` Фигура 2: ${second[rule]}. Фигура 3: `), `${rule}: ${said}`);
  }
});

test("growing figures say what is left out and what is asked, and label each stage", () => {
  const growth = examples("growth");
  assert.equal(
    describe(growth[0], ru),
    "Растущие фигуры из спичек стоят рядом; каждая следующая построена из предыдущей по одному и тому же правилу. Фигура 1: 4 спички, 1 квадрат. Фигура 2: 7 спичек, ряд из 2 квадратов. Фигура 3: 10 спичек, ряд из 3 квадратов. Фигуры с 4-й по 9-ю пропущены. Фигура 10 не нарисована: вместо неё пунктирная рамка со знаком вопроса.",
  );
  assert.match(describe(growth[4], ru), / Фигура 5 пропущена\. Фигура 6 не нарисована: /);
  assert.deepEqual(
    drawnWords(render(growth[0], noto, ru).svg).filter((w) => w !== "?"),
    ["Фигура 1", "Фигура 2", "Фигура 3", "Фигура 10"],
  );
});

test("a line of time says its rows, its slot and its jobs in Russian", () => {
  const timeline = examples("timeline");
  const said = (i: number) => describe(timeline[i], { lang: "ru", texts });
  assert.equal(
    said(6),
    "Линия времени с 9:00 до 13:00, деления через 30 мин. Полоски показывают, когда каждый занят. Ряды сверху вниз: Энн (девочка): с 9:00 до 10:00 и с 12:00 до 12:30; Бен (мальчик): с 9:30 до 10:30 и с 12:30 до 13:00; Кэт (ребёнок): с 10:30 до 11:00. Над линией пунктирная полоска со знаком вопроса: Игра, 60 мин, а когда — не сказано.",
  );
  assert.equal(
    said(18),
    "Линия времени с 6:00 до 8:00, деления через 5 мин. Ряды сверху вниз: Паром (корабль): первое отправление — 6:10, затем раз в 25 мин, последнее — 21:35.",
  );
  assert.equal(
    said(8),
    "Дела и сколько длится каждое: Смешать (яйцо), 10 мин; Испечь (кусок торта), 30 мин; Взбить (стакан молока), 10 мин; Украсить (праздничный торт), 10 мин; Накрыть (чашка), 15 мин. Стрелка идёт от дела к тому, которое можно начать только после него: сначала «Смешать», потом «Испечь»; сначала «Испечь», потом «Украсить»; сначала «Взбить», потом «Украсить». Одновременно работают 2 работника, каждый делает одно дело за раз, а начатое дело доводят до конца.",
  );
  assert.match(said(14), /План \(карандаш\), 2 дня; .*Стены \(дом\), 5 дней;/);
  assert.match(said(15), /Полоски показывают, когда каждый свободен\./);
  assert.match(said(17), /^Линия времени от 0 до 12 ч, деления через 1 ч\./);
  const words = (i: number) => drawnWords(render(timeline[i], noto, { lang: "ru", texts }).svg);
  assert.ok(words(1).includes("раз в 15 мин"), words(1).join(" | "));
  assert.ok(words(6).includes("занято") && words(6).includes("Игра, 60 мин:"));
  assert.ok(words(8).includes("2 работника:") && words(8).includes("30 мин"));
  assert.ok(words(17).includes("ч"));

  // What no example has: a bar's own words, a row once an hour, jobs that wait for none.
  const rows = {
    kind: "timeline",
    unit: "h",
    from: 0,
    to: 6,
    rows: [
      { label: "Bus", first: 1, every: 1 },
      { label: "Game", bars: [{ start: 2, end: 5, label: "Film" }] },
    ],
  };
  assert.deepEqual(check(rows), []);
  assert.match(
    describe(rows, { lang: "ru", texts }),
    /Автобус: первое отправление — 1 ч, затем раз в час; Игра: с 2 ч до 5 ч \(Фильм\)\.$/,
  );
  const drawn = drawnWords(render(rows, noto, { lang: "ru", texts }).svg);
  assert.ok(drawn.includes("раз в час") && drawn.includes("Фильм"), drawn.join(" | "));
  const jobs = { kind: "timeline", style: "jobs", jobs: [{ label: "Cook" }, { label: "Wash" }] };
  assert.deepEqual(check(jobs), []);
  assert.equal(
    describe(jobs, { lang: "ru", texts }),
    "Дела: Сварить; Умыться. Ни одно дело не ждёт другого.",
  );
});

test("words too long for the picture in Russian are refused, though the English fit", () => {
  const long = (word: string) =>
    ({ lang: "ru", texts: { ...texts, [word]: "Ш".repeat(40) } }) as const;
  const refused: [string, number, string, RegExp][] = [
    ["bars", 0, "Ribbon", /bars: their names leave too little room for the bars/],
    ["timeline", 1, "Bus", /rows: their labels leave too little room for the line of time/],
    ["timeline", 6, "Game", /slot: its label and bar do not fit/],
    ["timeline", 3, "Wash", /the scene is refused/],
  ];
  for (const [kind, i, word, problem] of refused) {
    const scene = examples(kind)[i];
    assert.deepEqual(check(scene), []);
    assert.throws(() => render(scene, noto, long(word)), problem, `${kind} ${i}`);
  }
  // "Фигура 4" is wider than "Stage 4", and a row as long as this has no room to spare.
  const row = { kind: "growth", rule: "stick-triangles", stages: [4, 5, 6, 7], ask: 12 };
  assert.deepEqual(check(row), []);
  assert.throws(() => render(row, noto, ru), /stages: with their labels in ru/);
});

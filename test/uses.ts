// A test file that another one imported would run its own tests a second time in that file's
// process, so what the tests share lives here.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { SceneError } from "../src/render.ts";
import { prove, type Task, turned } from "../src/solve/index.ts";

/** uses counts how many times a picture places an emoji. */
export function uses(svg: string, code: string): number {
  return svg.split(`href="#e${code}"`).length - 1;
}

/** once leaves out what stands in a list already: a fact told twice is refused. */
export const once = <T>(list: readonly T[]): T[] => [
  ...new Map(list.map((one) => [JSON.stringify(one), one])).values(),
];

/** spent is how many milliseconds of the processor's time a run takes, however busy the machine is. */
export function spent(run: () => void): number {
  const before = process.cpuUsage();
  run();
  const { user, system } = process.cpuUsage(before);
  return (user + system) / 1000;
}

/** examples are the example scenes of a kind, as examples/scenes/<kind>.json lists them. */
export function examples(kind: string): unknown[] {
  return JSON.parse(
    readFileSync(resolve(import.meta.dirname, `../examples/scenes/${kind}.json`), "utf8"),
  );
}

/** grades are the grade of each example scene of a kind, as examples/grades/<kind>.json lists them. */
export function grades(kind: string): { grade: number }[] {
  return JSON.parse(
    readFileSync(resolve(import.meta.dirname, `../examples/grades/${kind}.json`), "utf8"),
  );
}

/** texts are Russian words for the example scenes' own, which are their module's to translate. */
export const texts: Readonly<Record<string, string>> = {
  Was: "Было",
  Then: "Потом",
  Now: "Стало",
  Class: "Класс",
  Box: "Ящик",
  Brick: "Кирпич",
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
  Nuts: "Орехи",
  Oats: "Овёс",
  Raisins: "Изюм",
  Granny: "Бабушка",
  Dad: "Папа",
  "Pump A": "Насос A",
  "Pump B": "Насос B",
  Boat: "Лодка",
  "Is it even?": "Чётное?",
  "More than 10?": "Больше 10?",
  "Shared by 3?": "Делится на 3?",
  "Shared by 4?": "Делится на 4?",
  "Shared by 10?": "Делится на 10?",
  leaves: "выезд",
  arrives: "приезд",
  set: "поставили",
  noon: "полдень",
  half: "половина",
  "These are Blibs": "Это блибы",
  "These are not Blibs": "Это не блибы",
  Right: "Верно",
  Back: "Назад",
  Bob: "Боб",
  Cora: "Кора",
  Port: "Порт",
  School: "Школа",
  Library: "Читальня",
  Oli: "Оли",
  first: "первый",
  second: "второй",
  third: "третий",
  fourth: "четвёртый",
  chess: "шахматы",
  judo: "дзюдо",
  drama: "театр",
  Al: "Эл",
  Dee: "Дима",
  house: "дом",
  Foxes: "Лисы",
  Seals: "Нерпы",
  Hares: "Зайцы",
  Wolves: "Волки",
  Bears: "Мишки",
  round: "круглые",
  football: "футбол",
  swimming: "плавание",
  "Class 4A": "4 «А»",
  "apples: 16": "яблоки: 16",
  "pears: 14": "груши: 14",
  "25 pupils": "25 учеников",
  "has a pet": "есть питомец",
  "a cat": "кошка",
  "a dog": "собака",
  "32 pupils": "32 ученика",
  odd: "нечётные",
  "×3 table": "таблица на 3",
  "1 to 15": "от 1 до 15",
  "cinema: 17": "кино: 17",
  "theatre: 12": "театр: 12",
  "30 pupils": "30 учеников",
  "shared by 3": "делится на 3",
  "shared by 4": "делится на 4",
  "shared by 5": "делится на 5",
  "shared by 9": "делится на 9",
  "chess: 27": "шахматы: 27",
  "music: 25": "музыка: 25",
  "swim: 23": "плавание: 23",
  "60 pupils": "60 учеников",
  "Favourite sports": "Любимый спорт",
  Swimming: "Плавание",
  Tennis: "Теннис",
  "The flower bed": "Клумба",
  Tulips: "Тюльпаны",
  Roses: "Розы",
  Daisies: "Ромашки",
  "240 apples": "240 яблок",
  "Apples sold": "Продали яблок",
  Yellow: "Жёлтые",
  "40 pupils": "40 учеников",
  "How we get to school": "Как едем в школу",
  Walk: "Пешком",
  Car: "Машина",
  Bike: "Велосипед",
  "Lunch orders": "Заказы на обед",
  Pizza: "Пицца",
  Pasta: "Макароны",
  Salad: "Салат",
  "24 pupils": "24 ученика",
  "35 pupils": "35 учеников",
  "Class 5A": "5 «А»",
  Running: "Бег",
  Dance: "Танцы",
  "Class 5B": "5 «Б»",
  "The garden plan": "План сада",
  Lawn: "Газон",
  Vegetables: "Овощи",
  Flowers: "Цветы",
  books: "книг",
  "Books in the library": "Книги в библиотеке",
  Stories: "Рассказы",
  Other: "Другое",
  "24 hours": "24 часа",
  "A day of a cat": "День кошки",
  Sleep: "Сон",
  Play: "Игры",
  Hunt: "Охота",
  "300 people": "300 человек",
  "How people travel": "Кто на чём едет",
  "Pets in our street": "Питомцы на улице",
  Cats: "Кошки",
  Dogs: "Собаки",
  Fish: "Рыбки",
  "A juice mix": "Смесь соков",
  Apple: "Яблоко",
  Orange: "Апельсин",
  Grape: "Виноград",
  "40 ices": "40 порций",
  "60 ices": "60 порций",
  "50 ices": "50 порций",
  Monday: "Понедельник",
  Vanilla: "Ванильное",
  Chocolate: "Шоколадное",
  Tuesday: "Вторник",
  Wednesday: "Среда",
  "Seeds sown": "Посеяли семян",
  "Came up": "Взошли",
  "Did not": "Не взошли",
  Eaten: "Съедены",
  "48 marbles": "48 шариков",
  "Marbles in a bag": "Шарики в мешке",
  before: "до",
  after: "после",
  All: "Всё",
  Rest: "Остаток",
  Out: "Туда",
  "Pump C": "Насос C",
  "The job": "Работа",
  Tea: "Чай",
  Milk: "Молоко",
  mirror: "зеркало",
  real: "настоящее",
  Rabbit: "Кролик",
  Carrot: "Морковь",
  Well: "Колодец",
  Wes: "Уэс",
  Kay: "Кей",
  square: "квадрат",
  Moles: "Кроты",
  Otters: "Выдры",
  Swans: "Лебеди",
  Goats: "Козы",
  Bees: "Пчёлы",
  Crabs: "Крабы",
  Toads: "Жабы",
  Wasps: "Осы",
  "×5 table": "таблица на 5",
  "1 to 30": "от 1 до 30",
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
  "shared by 11": "делится на 11",
  Bicycle: "Велосипед",
  Tram: "Трамвай",
  Goal: "Цель",
  shows: "показывает",
  now: "сейчас",
  from: "с",
  later: "позже",
  "Grandma Ann": "Бабушка Энн",
  Cid: "Сид",
  Ian: "Иэн",
  children: "дети",
  gifts: "подарки",
  boys: "мальчики",
  girls: "девочки",
  animals: "звери",
  food: "еда",
  pupils: "ученики",
  clubs: "кружки",
  pets: "питомцы",
  clothes: "одежда",
  band: "оркестр",
  instruments: "инструменты",
  sailors: "моряки",
  boats: "лодки",
  campers: "туристы",
  tents: "палатки",
  readers: "читатели",
  "team A": "команда A",
  "team B": "команда B",
  jobs: "дела",
  riders: "всадники",
  horses: "лошади",
  seats: "места",
  gardeners: "садовники",
  plots: "грядки",
  art: "рисование",
  music: "музыка",
  "seat 1": "место 1",
  "seat 2": "место 2",
  "seat 3": "место 3",
  "seat 4": "место 4",
  "seat 5": "место 5",
  next: "потом",
  to: "до",
  "Grandpa Bob": "Дедушка Боб",
  "Grandma Liz": "Бабушка Лиз",
  Jack: "Джек",
  Gil: "Гил",
  Hal: "Хэл",
  Rex: "Рекс",
  Eve: "Ева",
  Fox: "Фокс",
  Guy: "Гай",
  Hope: "Хоуп",
  Bel: "Белла",
  Cas: "Кас",
  Gwen: "Гвен",
  Bay: "Гнедой",
  Cob: "Рыжий",
  Dun: "Серый",
  Elm: "Вяз",
  Mat: "Мэт",
  Pam: "Пэм",
  Rob: "Роб",
  Sue: "Сью",
  Ted: "Тед",
};

/**
 * turns gives the task under every turn of its options, as the gate turns them: the key moved with
 * its option, and each picture option's scene with it, lettered anew by its place.
 */
export function turns(task: Task): Task[] {
  return task.options.map((_, by) => turned(task, by));
}

/**
 * pictures is what a task offers when every option is a picture option: a letter option for each
 * scene, A first, and the scenes as its choices.
 */
export function pictures(choices: readonly unknown[]): {
  options: { letter: string }[];
  choices: readonly unknown[];
} {
  return { options: choices.map((_, i) => ({ letter: "ABCDEF"[i]! })), choices };
}

/**
 * latin finds the words in Latin letters that a Russian text holds, two letters or more in a row:
 * words of the picture's own that were left in English. A label of letters, as a point AB, counts
 * too, so a test names those it expects.
 */
export function latin(text: string, expected: readonly string[] = []): string[] {
  return (text.match(/\p{Script=Latin}{2,}/gu) ?? []).filter((word) => !expected.includes(word));
}

/** drawnWords are the words a picture draws: the content of each of its text elements. */
export function drawnWords(svg: string): string[] {
  return [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]!);
}

/** enumerated is what the solver enumerate answers, bare — a number, a text, a truth or a thing —, or why it does not. */
export function enumerated(question: object, givens: object, scene?: unknown): unknown {
  const proof = prove("enumerate", scene, question, givens);
  return proof.proved ? Object.values(proof.answer)[0] : proof.why;
}

/** candidates are what the solver enumerate could not tell apart, bare. */
export function candidates(question: object, givens: object, scene?: unknown): unknown[] {
  const proof = prove("enumerate", scene, question, givens);
  return proof.proved ? assert.fail("proved") : proof.candidates.map((c) => Object.values(c)[0]);
}

/** unasked are the problems with which the solver enumerate refuses a question. */
export function unasked(
  question: object,
  givens: object,
  scene?: unknown,
  options: readonly unknown[] = [],
): string[] {
  try {
    prove("enumerate", scene, question, givens, { options });
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  return assert.fail("the question was not refused");
}

/** rowOf is a scene of things in a row, number cards where they are texts. */
export const rowOf = (...things: (string | object)[]): object => ({
  kind: "line",
  style: "row",
  things: things.map((t) => (typeof t === "string" ? { card: t } : t)),
});

/** A task's offer in a test: its options, and the scenes of its picture options. */
type Offer = { options?: readonly unknown[]; choices?: readonly unknown[] };

/**
 * asker asks a solver: found is what it answers, bare — a number, a text, a letter, a truth or a
 * thing —, or why it does not; left are what it could not tell apart, bare; and refused are the
 * problems with which it refuses a question.
 */
export function asker(solver: string) {
  const ask = (question: object, givens?: object, scene?: unknown, offer?: Offer) =>
    prove(solver, scene, question, givens, offer);
  return {
    found(question: object, givens?: object, scene?: unknown, offer?: Offer): unknown {
      const proof = ask(question, givens, scene, offer);
      return proof.proved ? Object.values(proof.answer)[0] : proof.why;
    },
    left(question: object, givens?: object, scene?: unknown, offer?: Offer): unknown[] {
      const proof = ask(question, givens, scene, offer);
      assert.ok(!proof.proved, "proved");
      return proof.candidates.map((c) => Object.values(c)[0]);
    },
    refused(question: object, givens?: unknown, scene?: unknown, offer?: Offer): string[] {
      try {
        ask(question, givens as object, scene, offer);
      } catch (error) {
        assert.ok(error instanceof SceneError, String(error));
        return [...error.problems];
      }
      return assert.fail("the question was not refused");
    },
  };
}

/** offers are options of bare values: numbers, and texts. */
export const offers = (...values: (number | string)[]): { options: object[] } => ({
  options: values.map((v) => (typeof v === "number" ? { number: v } : { text: v })),
});

/** lot gives whole numbers from 0 to one less than most, the same row of them for the same seed. */
export function lot(seed: number): (most: number) => number {
  let state = seed;
  return (most) => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return Math.floor((state / 2_147_483_648) * most);
  };
}

/** told is the answer of a task that a solver proves, whatever its shape, or why there is none. */
export function told(
  solver: string,
  question: object,
  givens?: object,
  scene?: unknown,
  numbers: readonly number[] = [],
): unknown {
  const options = numbers.map((number) => ({ number }));
  const proof = prove(solver, scene, question, givens, { options });
  return proof.proved ? Object.values(proof.answer)[0] : proof.why;
}

/** refusals are the problems a solver refuses a task with. */
export function refusals(
  solver: string,
  question: unknown,
  givens?: unknown,
  scene?: unknown,
  options: readonly object[] = [],
): string[] {
  try {
    prove(solver, scene, question, givens, { options });
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the task was not refused");
}

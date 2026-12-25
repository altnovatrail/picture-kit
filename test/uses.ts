// A test file that another one imported would run its own tests a second time in that file's
// process, so what the tests share lives here.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { type Task, turned } from "../src/solve/index.ts";

/** uses counts how many times a picture places an emoji. */
export function uses(svg: string, code: string): number {
  return svg.split(`href="#e${code}"`).length - 1;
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

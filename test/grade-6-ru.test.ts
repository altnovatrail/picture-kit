import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { type Sheet, Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import { check, describe, render } from "../src/render.ts";
import { drawnWords, examples, latin, texts } from "./uses.ts";

const sheets: readonly Sheet[] = ["wide", "narrow", "phone"];
const ru = { lang: "ru", texts } as const;
const own = (more: Record<string, string>) => ({ lang: "ru", texts: more }) as const;

/** The least a word may be on a phone, in pixels, and how wide the picture stands there. */
const smallest = 9;
const phoneWide = 358;

test("columns of pairs and levers are drawn and said in Russian on every sheet", () => {
  for (const kind of ["pairs", "lever"])
    for (const [i, scene] of examples(kind).entries())
      for (const sheet of sheets) {
        const { alt, svg } = render(scene, noto, { ...ru, sheet });
        const at = `${kind} ${i + 1}, ${sheet}`;
        assert.deepEqual(latin(alt), [], at);
        assert.deepEqual(latin(drawnWords(svg).join(" ")), [], at);
      }
});

test("the words of columns of pairs and levers are legible on a phone, in both languages", () => {
  for (const kind of ["pairs", "lever"])
    for (const [i, scene] of examples(kind).entries())
      for (const say of [{}, ru]) {
        const { svg, width } = render(scene, noto, { ...say, sheet: "narrow" });
        const sizes = [...svg.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));
        const seen = Math.min(...sizes) * Math.min(1, phoneWide / width);
        assert.ok(seen >= smallest, `${kind} ${i + 1}: ${seen} px`);
      }
});

test("two columns say their cards, lines, choices, bold pairs and counts in Russian", () => {
  const said = (i: number) => describe(examples("pairs")[i], ru);
  assert.equal(
    said(0),
    "Два столбца карточек. Слева, под заголовком «дети»: девочка «Энн», мальчик «Бен» и девочка «Кэт»; справа, под заголовком «подарки»: воздушный змей, плюшевый мишка и барабан. Линии соединяют возможные пары: Энн — воздушный змей и плюшевый мишка; Бен — воздушный змей и барабан; Кэт — плюшевый мишка и барабан.",
  );
  assert.match(
    said(1),
    /Линии не нарисованы: число рядом с карточкой говорит, со сколькими карточками другого столбца она соединена: Том — 2, Сэм — 3, Радж — 1; Мия — 2, Зоя — знак вопроса, Лили — 2\.$/,
  );
  assert.match(
    said(4),
    /отметка 1 на сплошной линии — первый выбор, отметка 2 на штриховой — второй: Айви — первый выбор кошка, второй собака;/,
  );
  assert.match(said(5), / Жирными линиями показаны уже составленные пары: Лео — шляпа\.$/);
  const bare = {
    kind: "pairs",
    left: [{ label: "A" }, { label: "B" }],
    right: [{ label: "1" }],
  };
  assert.equal(
    describe(bare, ru),
    "Два столбца карточек. Слева: карточка «A» и карточка «B»; справа: карточка «1».",
  );
  assert.match(
    describe({ ...bare, links: [["A", "1", 1]] }, ru),
    /второй: A — первый выбор 1; B — ни одной линии\.$/,
  );
});

test("a card's Russian words keep to their length, and no two cards share them", () => {
  const scene = {
    kind: "pairs",
    left: [{ label: "art" }, { label: "drawing" }],
    right: [{ thing: "animal.cat" }],
    links: [["art", "animal.cat"]],
  };
  const fine = own({ art: "рисование", drawing: "черчение" });
  assert.deepEqual(check(scene, fine), []);
  assert.deepEqual(check(scene, own({ art: "изготовление", drawing: "черчение" })), [
    'left[0].label: "изготовление" has more than 10 characters in ru; give a shorter one',
  ]);
  assert.deepEqual(check(scene, own({ art: "рисование", drawing: "рисование" })), [
    'left[1]: "рисование" names another card already in ru; give each card a name of its own',
  ]);
  assert.deepEqual(check({ ...scene, titles: ["art", "pets"] }, { ...fine }), [
    '"pets": no words in ru; give them in the texts of the language',
  ]);
});

/** The left and the right end of each word of a picture that stands on its middle. */
function ends(scene: unknown, say: object): { from: number; to: number; width: number } {
  const { svg, width } = render(scene, noto, say);
  const title = /<text x="([\d.]+)"[^>]*>(musicians|instruments)</g;
  const at = [...svg.matchAll(title)].map((m) => Number(m[1]));
  // A letter of 16 pixels is 9 wide on the average at least.
  return { from: at[0]! - 4.5 * 8, to: at[1]! + 5.5 * 8, width };
}

test("a title longer than its column has room on both sides, and a narrow sheet a narrower gap", () => {
  const scene = {
    kind: "pairs",
    titles: ["musicians", "instruments"],
    left: [{ label: "A" }, { label: "B" }],
    right: [{ thing: "toy.drum" }, { thing: "toy.guitar" }],
    links: [["A", "toy.drum"]],
  };
  const wide = ends(scene, {});
  assert.ok(wide.from >= 0 && wide.to <= wide.width, JSON.stringify(wide));
  const long = examples("pairs")[13];
  const [whole, narrow] = (["wide", "narrow"] as const).map(
    (sheet) => render(long, noto, { ...ru, sheet }).width,
  );
  assert.ok(whole! > 424);
  assert.equal(narrow, 424);
});

test("a lever says its stand, hooks, loads and tilt in Russian", () => {
  const said = (i: number) => describe(examples("lever")[i], ru);
  assert.equal(
    said(0),
    "Рычаг стоит на подставке под серединой. С каждой стороны у него по 4 крючка, их номера идут от середины с 1. Слева на крючке 2 — гиря с числом 6; справа на крючке 3 — гиря со знаком вопроса. Он в равновесии.",
  );
  assert.match(
    said(1),
    /по 5 крючков.* 2 гири с числом 3; .*Он нарисован ровно, а над его серединой стоит знак вопроса: куда он наклонится, спрашивают\.$/,
  );
  assert.match(said(5), /справа ничего не висит\. Он наклонён влево, его левый конец внизу\.$/);
  assert.match(
    said(6),
    /^Рычаг висит на верёвке, привязанной к середине\. .* рычаг поменьше \(подвешен за середину; .*слева на крючке 2 — жёлтая звезда; справа на крючке 1 — 2 красных сердечка; он в равновесии\)/,
  );
  assert.match(said(8), /гиря с меткой x; .* у него по 1 крючку/);
  const beam = (hook: number, tilt: string) => ({
    hooks: 2,
    numbers: false,
    tilt,
    loads: [{ at: hook, things: [{ weight: "3" }] }],
  });
  const three = { kind: "lever", beams: [beam(1, "right"), beam(-1, "left"), beam(2, "right")] };
  assert.deepEqual(check(three), []);
  const words = describe(three, ru);
  assert.match(words, /^Три рычага рядом\. Первый рычаг стоит .* Второй рычаг .* Третий рычаг /);
  assert.match(words, /по 2 крючка\. .* Он наклонён вправо, его правый конец внизу\./);
  assert.match(describe({ ...three, beams: three.beams.slice(1) }, ru), /^Два рычага рядом\./);
});

test("on a narrow sheet levers side by side stand one under another when they are wide", () => {
  const scene = examples("lever")[4];
  const at = (sheet: Sheet) => {
    const { svg, width, height } = render(scene, noto, { sheet });
    const label = (name: string) =>
      Number(new RegExp(`<text x="[\\d.]+" y="([\\d.]+)"[^>]*>${name}<`).exec(svg)![1]);
    return { width, height, a: label("A"), b: label("B") };
  };
  const [wide, narrow] = [at("wide"), at("narrow")];
  assert.equal(wide.a, wide.b);
  assert.ok(narrow.b > narrow.a + 100);
  assert.ok(narrow.width < 424 && narrow.height > wide.height);
});

test("a grid's days of three letters, two or more on a side, are the Russian days of two", () => {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const scene = (labels: string[]) => ({
    kind: "grid",
    cells: [labels.map((_, i) => String(i + 1))],
    colLabels: labels,
  });
  const week = render(scene(days), noto, { lang: "ru" });
  assert.deepEqual(
    drawnWords(week.svg).filter((w) => !/^\d$/.test(w)),
    ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"],
  );
  assert.match(week.alt, /Столбцы подписаны слева направо: Пн, Вт, Ср, Чт, Пт, Сб, Вс\./);
  assert.match(
    describe({ kind: "grid", cells: [["1"], ["2"]], rowLabels: ["Sat", "Sun"] }, ru),
    /Сб/,
  );
  // One day alone may be another word: the Sun beside the Moon.
  assert.deepEqual(check(scene(["Sun", "A"]), { lang: "ru" }), [
    '"Sun": no words in ru; give them in the texts of the language',
  ]);
  assert.match(describe(scene(["Sun", "Mon"]), own({ Sun: "Солнце" })), /направо: Солнце, Пн\./);
  assert.match(describe(scene(days)), /Mon, Tue, Wed/);
});

test("a folded sheet of half squares is measured by Russian numbers", () => {
  const scene = {
    kind: "fold",
    sheet: { rows: 5, cols: 5 },
    folds: ["top-left onto bottom-right", "bottom-left onto top-right"],
    holes: [{ at: [2, 3], shape: "cross" }],
    show: "ask",
  };
  assert.match(describe(scene, ru), /, 2,5 клетки в ширину и 5 в высоту, в 4 слоя бумаги\./);
  assert.match(describe(scene), /2\.5/);
  const high = {
    ...scene,
    folds: ["top-left onto bottom-right", "top-right onto bottom-left"],
    holes: [{ at: [3, 3], shape: "cross" }],
  };
  assert.match(describe(high, ru), / в ширину и 2,5 в высоту, /);
});

test("a tongue tells the words the caller gave from its own", () => {
  const tongue = new Tongue("ru", { Garden: "Сад" });
  assert.deepEqual(
    ["Garden", "Tom", "constructor"].map((t) => tongue.gives(t)),
    [true, false, false],
  );
  assert.equal(new Pen().tongue.gives("Garden"), false);
});

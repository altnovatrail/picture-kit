import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { describe, render } from "../src/render.ts";
import { drawnWords, examples, grades, latin, texts } from "./uses.ts";

const folder = resolve(import.meta.dirname, "../examples/grades");
const ru = { lang: "ru", texts } as const;
const phone = { ...ru, sheet: "narrow" } as const;

/** The scenes of grade 4, each with the name of its place in the gallery. */
const scenes = readdirSync(folder).flatMap((file) => {
  const kind = file.slice(0, -".json".length);
  const levels = grades(kind);
  return examples(kind).flatMap((scene, i) =>
    levels[i]?.grade === 4 ? [{ kind, at: `${kind} ${i}`, scene }] : [],
  );
});

// The words a code hides are its message, written in Latin letters, and no words of ours.
const hidden = /\p{Lu}{2,}/gu;

test("every grade-4 scene draws and says itself in Russian on both sheets, no English left", () => {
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

test("cups turned over, a train, a painted block and a rolled die are said in Russian", () => {
  const said = (kind: string, i: number) => describe(examples(kind).at(i), phone);
  assert.equal(
    said("line", -1),
    "6 картинок в ряд, слева направо: чашка дном вниз, чашка дном вверх, чашка дном вниз, чашка дном вверх, чашка дном вниз, чашка дном вверх.",
  );
  assert.equal(
    said("motion", -2),
    "Прямая дорога идёт дальше в обе стороны от точки A. Точка на ней: A. Паровоз с вагонами длиной 180 м, начало поезда в точке A, движется вправо, 15 м в секунду.",
  );
  assert.match(
    said("blocks", -1),
    /расчерчен на кубики со стороной 1, покрашены грани: верхняя и передняя, остальные грани белые\.$/,
  );
  assert.match(
    said("die", -1),
    /с клетки на клетку: вправо, вправо, вправо, к нам, к нам, влево, влево, к нам\.$/,
  );
  assert.match(said("venn", -1), /^Диаграмма из трёх кругов в рамке с надписью «60 учеников»: /);
  assert.match(said("puzzlegrid", -1), /^Три таблицы, в каждой 3 строки и 3 столбца, /);
});

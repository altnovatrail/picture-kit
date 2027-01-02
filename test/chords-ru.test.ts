import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { check, describe, render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

const ru = { lang: "ru" } as const;
const own = (texts: Record<string, string>) => ({ lang: "ru", texts }) as const;
const said = (scene: unknown) => describe(scene, ru);

/** A picture's words without its points: letters alone, or two that name a line, "AC". */
const plain = (words: string) => latin(words.replace(/(?<!\p{L})[A-L]{1,2}(?!\p{L})/gu, ""));

test("points on a circle and the lines between them are drawn and said in Russian on every sheet", () => {
  for (const [i, scene] of examples("chords").entries())
    for (const sheet of ["wide", "narrow", "phone"] as const) {
      const drawn = render(scene, noto, { ...ru, sheet });
      assert.deepEqual(plain(drawn.alt), [], `scene ${i}`);
      assert.deepEqual(plain(drawnWords(drawn.svg).join(" ")), [], `scene ${i}`);
      // The picture itself is the same as in English: only the words in its title differ.
      const untitled = (svg: string) => svg.replace(/<title>.*?<\/title>/s, "");
      assert.equal(untitled(drawn.svg), untitled(render(scene, noto, { sheet }).svg), `scene ${i}`);
      const sizes = [...drawn.svg.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));
      const shown = sheet === "phone" ? Math.min(0.8, 255 / drawn.width) : 358 / drawn.width;
      if (sizes.length > 0) assert.ok(Math.min(...sizes) * Math.min(1, shown) >= 9, `scene ${i}`);
    }
});

test("the Russian words name the points, their gaps, the lines, the arcs and the regions", () => {
  const scenes = examples("chords");
  const six =
    "Круг, на его границе 6 точек, промежутки между соседними равны; точки подписаны буквами от A до F по часовой стрелке, начиная с верхней.";
  assert.equal(
    said(scenes[0]),
    `${six} В точках по порядку: девочка; мальчик; девочка; мальчик; девочка; мальчик. Проведено 5 синих отрезков: AC, AD, BE, BF и CE.`,
  );
  assert.equal(
    said(scenes[2]),
    `${six} Каждые две точки соединены отрезком; отрезки синие, всего их 15. Отрезки AD, BE и CF проходят через одну точку внутри круга.`,
  );
  assert.ok(
    said(scenes[6]).startsWith(
      `${six} Проведены 4 оранжевых отрезка: AC, AD, BF и CE. Части круга пронумерованы сверху вниз, а на одном уровне слева направо: часть 1 ограничена отрезками AD и BF, а также дугой от F до A; `,
    ),
  );
  assert.match(said(scenes[6]), /; часть 3 ограничена отрезками AC, AD и BF; /);
  assert.equal(
    said(scenes[7]),
    "Круг, на его границе 5 точек, промежутки между соседними не все равны; точки подписаны буквами от A до E по часовой стрелке, начиная с верхней. Отрезков между точками нет. Подписаны дуги между соседними точками, по часовой стрелке: от A до B — 60°; от B до C — 90°; от C до D — 60°; от D до E — 60°; от E до A — знак вопроса.",
  );
  assert.match(said(scenes[8]), /В точках по порядку: лиса; кролик; медведь; .* бурундук\./);
});

test("points with no labels are told by their places, and a label takes its words in Russian", () => {
  const bare = (more: object) => ({ kind: "chords", points: 10, ...more });
  const head =
    "Круг, на его границе 10 точек, промежутки между соседними равны; 1-я точка — наверху, остальные — по часовой стрелке от неё.";
  assert.equal(said(bare({})), `${head} Отрезков между точками нет.`);
  assert.equal(
    said(bare({ chords: [[1, 4]], arcs: [36, "?", ...Array(8).fill(null)], color: "red" })),
    `${head} Проведён 1 красный отрезок между точками: от 2-й до 5-й. Подписаны дуги между соседними точками, по часовой стрелке: от 1-й точки до 2-й — 36°; от 2-й точки до 3-й — знак вопроса.`,
  );
  const half = { kind: "chords", points: 2, labels: ["A1", "Al"], chords: [[0, 1]], numbers: true };
  assert.match(
    describe(half, own({ Al: "Ал" })),
    /точки подписаны по часовой стрелке, начиная с верхней: A1 и Ал\. Проведён 1 синий отрезок: A1–Ал\. .* часть 1 ограничена отрезком A1–Ал и дугой от Ал до A1; /,
  );
  assert.ok(drawnWords(render(half, noto, own({ Al: "Ал" })).svg).includes("Ал"));
  // A label with no Russian, or one too long for its place, is refused in Russian alone.
  assert.deepEqual(check(half), []);
  assert.match(check(half, ru)[0]!, /^"Al": no words in ru/);
  assert.match(check(half, own({ Al: "Алик" }))[0]!, /^labels\[1\]: "Алик" has more than 2 char/);
  // So is one wider than the English one it stands for, where it would touch the degrees of an arc.
  const close = {
    kind: "chords",
    points: 3,
    steps: 24,
    at: [0, 11, 12],
    labels: ["i", "j", "l"],
    arcs: [null, "?", null],
  };
  const apart = { ...close, at: [0, 9, 12] };
  const wide = own({ i: "ЩЩ", j: "ЩЮ", l: "ЮЩ" });
  assert.deepEqual(check(close), []);
  assert.deepEqual(check(apart, wide), []);
  assert.deepEqual(check(close, wide), [
    "arcs[1]: overlaps labels[1]; space the points out",
    "arcs[1]: overlaps labels[2]; space the points out",
  ]);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import type { SpinnerScene } from "../src/kinds/spinner.ts";
import { describe, render, SceneError } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

const ru = { lang: "ru" } as const;
const scene = (rest: Omit<SpinnerScene, "kind">): SpinnerScene => ({ kind: "spinner", ...rest });
const plain = (k: number) =>
  Array.from({ length: k }, () => ({ color: "red" }) as { color: "red"; text?: string });

test("every example draws and says itself in Russian on every sheet, as large as in English", () => {
  examples("spinner").forEach((example, i) => {
    for (const sheet of ["wide", "narrow", "phone"] as const) {
      const { svg, alt, width } = render(example, noto, { ...ru, sheet });
      assert.deepEqual(latin(alt), [], `example ${i}`);
      assert.deepEqual(latin(drawnWords(svg).join(" ")), [], `example ${i}`);
      const english = render(example, noto, { sheet });
      assert.equal(width, english.width, `example ${i}`);
      assert.equal(drawnWords(svg).length, drawnWords(english.svg).length, `example ${i}`);
    }
    // On a phone 390 wide no letter is under 9 px.
    const { svg, width } = render(example, noto, { ...ru, sheet: "narrow" });
    for (const [, size] of svg.matchAll(/font-size="([\d.]+)"/g))
      assert.ok(Number(size) * Math.min(1, 390 / width) >= 9, `example ${i}: ${size} of ${width}`);
  });
});

test("the Russian words say parts, things, labels and tables", () => {
  const said = (s: SpinnerScene) => describe(s, ru);
  const at = (i: number) => said(examples("spinner")[i] as SpinnerScene);
  assert.equal(
    at(0),
    "Вертушка из 4 равных частей, сверху по часовой стрелке: красная, синяя, красная и жёлтая; в центре на оси вращается стрелка.",
  );
  assert.equal(
    at(10),
    "Вертушка из 3 частей с углами 150°, 120° и 90°, сверху по часовой стрелке: красная, синяя и жёлтая, угол каждой части написан рядом с ней; в центре на оси вращается стрелка.",
  );
  assert.equal(
    at(4),
    "В банке A — 2 красных шарика и 3 синих шарика. В банке B — 3 красных шарика и 6 синих шариков.",
  );
  assert.equal(at(14), "В корзинке — 4 яблока, 2 груши и 3 лимона.");
  const sectors = [
    { color: "white", text: "1.5" },
    { color: "blue", thing: "fruit.pear" },
  ] as const;
  assert.equal(
    said(
      scene({
        spinners: [
          { sectors: [...sectors], pointer: "rim" },
          { sectors: plain(3), label: "Max" },
        ],
        bags: [
          { items: [{ thing: "fruit.apple", count: 1 }] },
          { holder: "box", items: [{ thing: "fruit.pear", count: 21 }] },
        ],
      }),
    ),
    "Две вертушки. Первая вертушка из 2 равных частей, сверху по часовой стрелке: 1,5 на белой и груша на синей; она вращается под указателем на краю. Вертушка «Макс» из 3 равных частей, сверху по часовой стрелке: красная, красная и красная; в центре на оси вращается стрелка. В первой банке — 1 яблоко. Во второй коробке — 21 груша.",
  );
  const faces =
    "Таблица для двух игральных кубиков: сбоку грани первого кубика, 1, 2, 3, 4, 5 и 6, сверху грани второго, 1, 2, 3, 4, 5 и 6; ";
  assert.equal(at(8), `${faces}в каждой клетке их сумма.`);
  assert.equal(at(9), `${faces}клетки пустые, для произведений.`);
  assert.equal(
    said(scene({ table: { op: "difference" } })),
    `${faces}в каждой клетке их разность, из большего числа вычитается меньшее.`,
  );
});

test("a table of differences takes the smaller from the larger", () => {
  const table = scene({ table: { op: "difference" } });
  const words = drawnWords(render(table, noto).svg);
  assert.deepEqual(words, drawnWords(render(table, noto, ru).svg));
  for (let d = 0; d <= 5; d++) {
    // The cells of a difference, and beside them its face down the side and along the top.
    const cells = d === 0 ? 6 : 2 * (6 - d);
    assert.equal(words.filter((w) => w === String(d)).length, cells + (d === 0 ? 0 : 2), `${d}`);
  }
  assert.ok(words.includes("−"));
  assert.match(describe(table), /in each cell their difference, the larger less the smaller\.$/);
  assert.match(
    describe(scene({ table: { op: "difference", blank: true } })),
    /its cells are empty, for their differences, the larger less the smaller\.$/,
  );
});

test("a number below zero on a part takes its sign in Russian", () => {
  const sectors = plain(4).map((x, i) => ({ ...x, text: String(i - 2) }));
  const { svg, alt } = render(scene({ spinners: [{ sectors }] }), noto, ru);
  assert.ok(drawnWords(svg).includes("−2"));
  assert.match(alt, /−2 на красной, −1 на красной, 0 на красной и 1 на красной/);
});

test("a Russian word that its place has no room for is refused", () => {
  const refuses = (s: SpinnerScene, words: Record<string, string>, problem: string) =>
    assert.throws(
      () => render(s, noto, { ...ru, texts: words }),
      (e) => {
        assert.ok(e instanceof SceneError);
        assert.deepEqual(e.problems, [problem]);
        return true;
      },
    );
  const win = plain(2).map((x) => ({ ...x, text: "Win" }));
  refuses(
    scene({ spinners: [{ sectors: win }] }),
    { Win: "Победа" },
    'spinners[0].sectors[0].text: "Победа" has more than 3 characters in ru; give a shorter one',
  );
  const narrow = plain(9).map((x, i) => (i === 4 ? { ...x, text: "ill" } : x));
  refuses(
    scene({ spinners: [{ sectors: narrow }] }),
    { ill: "ЖШЩ" },
    'spinners[0].sectors[4].text: "ЖШЩ" does not fit a part of 40°',
  );
  const bag = { items: [{ thing: "fruit.apple", count: 2 }], label: "Big" };
  refuses(
    scene({ bags: [bag] }),
    { Big: "Огромная" },
    'bags[0].label: "Огромная" has more than 6 characters in ru; give a shorter one',
  );
  const pair = ["Ann", "Bea"].map((label) => ({
    sectors: plain(2).map((x, i) => ({ ...x, text: String(i + 1) })),
    label,
  }));
  refuses(
    scene({ spinners: pair, table: { op: "+" } }),
    { Ann: "Аня", Bea: "Беата" },
    'spinners[1].label: "Беата" has more than 3 characters in ru; give a shorter one',
  );
});

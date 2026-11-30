import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/index.ts";
import { display, placesOf, readOf, viewed } from "../src/kinds/display.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { examples, uses } from "./uses.ts";

const gallery = examples("display") as Obj[];

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  display.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = display.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

const parts = (svg: string, name: string) => svg.split(`class="${name}"`).length - 1;
const one = (panel: Obj, more: Obj = {}): Obj => ({ kind: "display", panels: [panel], ...more });

test("every segment of every place is drawn once, lit, dark or broken", () => {
  const lit: Record<string, number> = { "2026": 22, "07:48": 20, "1": 2, "8-8": 15, " 7": 3 };
  for (const [text, k] of Object.entries(lit)) {
    const { svg, width } = drawn(one({ text }));
    const places = [...text].filter((c) => c !== ":").length;
    assert.equal(parts(svg, "lit"), k, text);
    assert.equal(parts(svg, "unlit"), 7 * places - k, text);
    assert.equal(parts(svg, "broken"), 0, text);
    assert.equal(parts(svg, "colon"), text.includes(":") ? 2 : 0, text);
    assert.equal(parts(svg, "panel"), 1);
    assert.ok(width <= 640);
  }
  const broken = drawn(
    one({
      cells: [
        { digit: "0", broken: ["middle"] },
        { lit: ["top", "upper-left"], broken: ["bottom", "lower-right"] },
        ":",
        "5",
      ],
    }),
  ).svg;
  assert.equal(parts(broken, "lit"), 6 + 2 + 5);
  assert.equal(parts(broken, "broken"), 3);
  assert.equal(parts(broken, "unlit"), 21 - 13 - 3);
  assert.equal(parts(broken, "colon"), 2);
});

test("panels stand one under another, labelled, and cuts carry scissors", () => {
  const two = drawn({
    kind: "display",
    panels: [
      { label: "before", text: "09:59" },
      { label: "after", text: "10:00" },
    ],
  });
  assert.equal(parts(two.svg, "panel"), 2);
  assert.match(two.svg, />before<\/text>/);
  assert.match(two.svg, />after<\/text>/);
  const cut = drawn(one({ text: "20195", cuts: [2, 3] }, { style: "card" }));
  assert.equal(parts(cut.svg, "cut"), 2);
  assert.equal(uses(cut.svg, "2702"), 2);
  const plain = drawn(one({ text: "20195" }, { style: "card" }));
  assert.ok(cut.height > plain.height, "the scissors stand above the strip");
});

test("the style and the colour set the ground and the lit segments", () => {
  const screen = drawn(one({ text: "8" })).svg;
  assert.match(screen, /class="panel"[^>]*fill="#2b3242"/);
  assert.match(screen, /class="lit"[^>]*fill="#e8453c"/);
  const card = drawn(one({ text: "8" }, { style: "card", color: "blue" })).svg;
  assert.match(card, /class="panel"[^>]*fill="#ffffff"/);
  assert.match(card, /class="lit"[^>]*fill="#3d7fe0"/);
  const black = drawn(one({ text: "8" }, { style: "card" })).svg;
  assert.match(black, /class="lit"[^>]*fill="#2b3242"/);
});

test("a long strip is drawn smaller, and one too long is refused", () => {
  const long = drawn(one({ text: "123456789012" }));
  assert.ok(long.width <= 640, String(long.width));
  assert.match(long.svg, /scale\(0\.8\d+\)/);
  assert.deepEqual(checked(one({ text: "123456789012", label: "in a mirror" })), [
    "panels: the widest panel, with the labels, is 828 px wide, and a picture is drawn at no less than 0.8 of its size within 640 px, so at most 770; show fewer places or shorter labels",
  ]);
});

test("each limit is refused with its path", () => {
  const cases: [Obj, string[]][] = [
    [{ kind: "display" }, ["panels: must be a list"]],
    [
      { kind: "display", panels: [], size: 2 },
      ["scene.size: not a member of this kind", "panels: must hold at least 1"],
    ],
    [
      { kind: "display", panels: Array.from({ length: 5 }, () => ({ text: "1" })) },
      ["panels: must hold at most 4"],
    ],
    [{ kind: "display", panels: [7] }, ["panels[0]: must be a panel with text or cells"]],
    [one({ text: "1", cells: ["1"] }), ["panels[0]: give text or cells, not both"]],
    [one({ label: "A" }), ["panels[0]: give text, the characters shown, or cells"]],
    [one({ text: "12a" }), ['panels[0].text: "a" cannot be shown; use digits, ":", "-" and " "']],
    [one({ text: "1234567890123" }), ["panels[0].text: at most 12 characters"]],
    [one({ text: "   " }), ["panels[0].text: lights nothing; show a digit"]],
    [one({ text: "1", label: "a label too long" }), ["panels[0].label: at most 12 characters"]],
    [one({ text: "1", colour: "red" }), ["panels[0].colour: not a member of this kind"]],
    [one({ cells: [] }), ["panels[0].cells: must hold at least 1"]],
    [
      one({ cells: ["12", 3, {}] }),
      [
        'panels[0].cells[0]: must be one character: a digit, ":", "-" or " "',
        "panels[0].cells[1]: must be a character, or an object with digit or lit",
        "panels[0].cells[2]: give digit, the digit it shows, or lit, the segments it lights",
      ],
    ],
    [
      one({
        cells: [
          { digit: "1", lit: ["top"] },
          { digit: "x" },
          { lit: ["top", "top", "side"] },
          { digit: "8", broken: ["middle"] },
          { lit: ["top"], broken: [], shade: 1 },
        ],
      }),
      [
        "panels[0].cells[0]: give digit or lit, not both",
        'panels[0].cells[1].digit: must be a digit or "-"',
        "panels[0].cells[2].lit[1]: names top twice",
        "panels[0].cells[2].lit[2]: must be one of top, upper-left, upper-right, middle, lower-left, lower-right, bottom",
        "panels[0].cells[3].broken[0]: middle is lit; a broken segment never lights",
        "panels[0].cells[4].shade: not a member of this kind",
        "panels[0].cells[4].broken: must hold at least 1",
      ],
    ],
    [
      one({ text: "12:30", cuts: [1] }),
      ["panels[0].cuts: only a strip of digits is cut; this panel has a colon"],
    ],
    [
      one({ text: "12345", cuts: [3, 2, 5, 1.5] }),
      [
        "panels[0].cuts[1]: cuts go from the left, each after a later place",
        "panels[0].cuts[2]: must be from 1 to 4",
        "panels[0].cuts[3]: must be a whole number",
      ],
    ],
    [one({ text: "1" }, { style: "neon" }), ["style: must be one of screen, card"]],
    [
      one({ text: "1" }, { color: "black" }),
      ["color: lit segments on a screen take one of red, orange, yellow, green, blue, pink, white"],
    ],
    [
      one({ text: "1" }, { style: "card", color: "yellow" }),
      [
        "color: lit segments on a card take one of red, orange, green, blue, purple, pink, brown, black",
      ],
    ],
  ];
  for (const [scene, problems] of cases)
    assert.deepEqual(checked(scene), problems, JSON.stringify(scene));
});

test("the places read as digits, and a view turns them", () => {
  const read = (text: string) =>
    placesOf({ text })
      .map((p) => (p.colon ? ":" : readOf(p.lit)))
      .join("");
  assert.equal(read("0123456789"), "0123456789");
  assert.equal(read(" -1"), " -1");
  const shown = (text: string, view: "half-turn" | "mirror" | "water") =>
    viewed(placesOf({ text }), view)
      .map((p) => (p.colon ? ":" : (readOf(p.lit) ?? "?")))
      .join("");
  // Turned half round, a 6 is a 9, a 2 and a 5 stay, and a 1 moves to the left of its place.
  assert.equal(shown("0123456789", "half-turn"), "68?95??210");
  // In a mirror a 2 is a 5; in water a 2 is a 5 too, and a 3 stays.
  assert.equal(shown("0123456789", "mirror"), "?8??2??510");
  assert.equal(shown("0123456789", "water"), "0153?2??8?");
  assert.equal(shown("12:51", "mirror"), "12:51");
  assert.equal(shown("12:51", "as-is" as "water"), "12:51");
});

test("the words name every place, its segments, broken ones and cuts", () => {
  assert.equal(
    display.describe(one({ text: "2026" })),
    "A digital display on a dark screen, the lit segments red and the dark ones faintly seen. It shows 4 places, from the left: 2, 0, 2, 6. Each place has seven segments, top, upper left, upper right, middle, lower left, lower right and bottom, and a digit lights them as on a digital clock: 0 lights top, upper left, upper right, lower left, lower right and bottom; 2 lights top, upper right, middle, lower left and bottom; 6 lights top, upper left, middle, lower left, lower right and bottom.",
  );
  assert.equal(
    display.describe(
      one(
        {
          label: "in a mirror",
          cells: [
            { lit: ["upper-left", "lower-left"] },
            { digit: "7", broken: ["middle"] },
            ":",
            " ",
            "-",
          ],
        },
        { style: "card", color: "green" },
      ),
    ),
    'A card with digits drawn as on a digital display, the lit segments green and the others pale grey. Labelled "in a mirror", it shows 5 places, from the left: a place lit at upper left and lower left; 7, its middle marked broken; a colon; a dark place; a minus, the middle segment alone. Each place has seven segments, top, upper left, upper right, middle, lower left, lower right and bottom, and a digit lights them as on a digital clock: 7 lights top, upper right and lower right.',
  );
  const words = display.describe({
    kind: "display",
    panels: [
      { label: "A", text: "1" },
      { text: "31415", cuts: [2] },
      { text: "9", cuts: [] },
    ],
  });
  assert.match(words, /^3 digital displays, one under another, each on a dark screen/);
  assert.match(words, /The first, labelled "A", shows 1 place, from the left: 1\./);
  assert.match(
    words,
    /The second shows 5 places, from the left: 3, 1, 4, 1, 5\. A dashed cut line with scissors stands after the 2nd place\./,
  );
  const many = display.describe(one({ text: "123456789012", cuts: [1, 2, 3, 11] }));
  assert.match(
    many,
    /4 dashed cut lines with scissors stand after the 1st, 2nd, 3rd and 11th places\./,
  );
  assert.match(
    display.describe({ kind: "display", style: "card", panels: [{ text: "1" }, { text: "2" }] }),
    /^2 cards, one under another, each with digits drawn as on a digital display/,
  );
});

test("every example passes its check and draws the same bytes twice", () => {
  assert.ok(gallery.length >= 20);
  for (const scene of gallery) {
    assert.deepEqual(checked(scene), [], JSON.stringify(scene));
    const a = render(scene, noto);
    assert.equal(a.svg, render(scene, noto).svg);
    assert.ok(a.width <= 640, String(a.width));
  }
});

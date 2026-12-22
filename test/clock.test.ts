import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import type { Kind } from "../src/kind.ts";
import { angles, clock, hourColor, mirrored } from "../src/kinds/clock.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { ink } from "../src/style.ts";
import { drawnWords, examples, latin } from "./uses.ts";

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

/** turns reads the angle each hand of a class is drawn at, in order. */
function turns(svg: string, hand: string): number[] {
  return [
    ...svg.matchAll(new RegExp(`transform="rotate\\(([-\\d.]+) [^"]*" class="${hand}"`, "g")),
  ].map((m) => Number(m[1]));
}

test("the hands follow the time, the hour hand moving between the hours", () => {
  const times: [string, number, number][] = [
    ["12:00", 0, 0],
    ["3:00", 90, 0],
    ["3:30", 105, 180],
    ["9:45", 292.5, 270],
    ["6:05", 182.5, 30],
    ["15:30", 105, 180],
    ["0:20", 10, 120],
    ["11:59", 359.5, 354],
  ];
  for (const [time, hour, minute] of times) {
    assert.deepEqual(angles(time), { hour, minute }, time);
    const { svg } = drawn(clock, { kind: "clock", clocks: [{ time }] });
    assert.deepEqual(turns(svg, "hour"), [hour], `${time}: hour hand`);
    assert.deepEqual(turns(svg, "minute"), [minute], `${time}: minute hand`);
  }
});

test("every clock has 60 marks and its numbers; an asked clock has no hands", () => {
  for (const k of [1, 3, 4, 5, 6]) {
    const clocks = Array.from({ length: k }, (_, i) =>
      i === k - 1 ? { ask: true } : { time: `${i + 1}:00` },
    );
    const { svg, width } = drawn(clock, { kind: "clock", clocks });
    assert.ok(width <= 660, `${k} clocks: ${width} wide`);
    assert.equal(parts(svg, "tick"), 60 * k);
    assert.equal(parts(svg, "hour"), k - 1);
    assert.equal(parts(svg, "minute"), k - 1);
    assert.equal(svg.split('<g class="numbers">').length - 1, k);
  }
  const numbers = (face: string) =>
    drawn(clock, { kind: "clock", face, clocks: [{ time: "1:00" }] }).svg.split("</text>").length -
    1;
  assert.equal(numbers("numbers"), 12);
  assert.equal(numbers("quarters"), 4);
  assert.equal(numbers("ticks"), 0);
});

test("the examples pass and give the same bytes each time", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/clock.json"), "utf8"),
  ) as Obj[];
  assert.ok(scenes.length >= 8);
  for (const s of scenes) assert.equal(drawn(clock, s).svg, drawn(clock, structuredClone(s)).svg);
});

test("every limit refuses with its path", () => {
  const one = (c: Obj, more: Obj = {}): Obj => ({ kind: "clock", clocks: [c], ...more });
  const time = 'must be a time "H:MM", hours 0 to 23, minutes 00 to 59, or ask: true';
  const cases: [Obj, string][] = [
    [one({ time: "3:60" }), `clocks[0].time: ${time}`],
    [one({ time: "24:00" }), `clocks[0].time: ${time}`],
    [one({ time: "3:5" }), `clocks[0].time: ${time}`],
    [one({ time: 3 }), `clocks[0].time: ${time}`],
    [one({}), `clocks[0].time: ${time}`],
    [one({ ask: true, time: "3:00" }), "clocks[0].time: an asked clock shows no time"],
    [one({ ask: false, time: "3:00" }), "clocks[0].ask: must be true, or left out"],
    [one({ time: "3:00", digital: "yes" }), "clocks[0].digital: must be true or false"],
    [one({ time: "3:00", label: "breakfast" }), "clocks[0].label: at most 8 characters"],
    [
      one({ time: "3:00", color: "teal" }),
      "clocks[0].color: must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black",
    ],
    [one({ time: "3:00", hands: 2 }), "clocks[0].hands: not a member of this kind"],
    [one({ time: "3:00" }, { face: "roman" }), "face: must be one of numbers, quarters, ticks"],
    [{ kind: "clock", clocks: [] }, "clocks: must hold at least 1"],
    [
      { kind: "clock", clocks: Array.from({ length: 7 }, () => ({ time: "1:00" })) },
      "clocks: must hold at most 6",
    ],
  ];
  for (const [s, problem] of cases)
    assert.ok(
      checked(clock, s).includes(problem),
      `${problem}\n got: ${checked(clock, s).join(" | ")}`,
    );
});

test("the words say where each hand points", () => {
  assert.equal(
    clock.describe({ kind: "clock", clocks: [{ time: "3:30" }] }),
    "A clock with the numbers 1 to 12, showing 3:30: the minute hand points at 6, the hour hand is halfway between 3 and 4.",
  );
  assert.equal(
    clock.describe({
      kind: "clock",
      clocks: [
        { time: "12:07", label: "A" },
        { ask: true, label: "B" },
      ],
    }),
    "2 clocks in a row, each with the numbers 1 to 12. Clock A: 12:07: the minute hand points between 1 and 2, at minute 7, the hour hand is between 12 and 1. Clock B: no hands, a question mark in the middle.",
  );
});

test("the words say how the clocks stand when they fill two rows", () => {
  const times = ["1:00", "2:00", "3:00", "4:00", "5:00", "6:00"];
  const words = clock.describe({ kind: "clock", clocks: times.map((time) => ({ time })) });
  assert.match(
    words,
    /^6 clocks in 2 rows, read row by row, from the left, each with the numbers 1 to 12\. Clock 1: 1:00/,
  );
});

test("a mirrored clock is drawn left for right, its hands and numbers too", () => {
  const { svg } = drawn(clock, { kind: "clock", clocks: [{ time: "3:00", mirror: true }] });
  const mirror = svg.indexOf('<g class="mirror" transform="translate(');
  assert.ok(mirror >= 0);
  assert.match(svg, /<g class="mirror" transform="translate\([\d.]+ 0\) scale\(-1 1\)">/);
  // the hands keep the real time, and the mirror turns them
  assert.ok(svg.indexOf('class="hour"') > mirror);
  assert.ok(svg.indexOf('class="numbers"') > mirror);
  assert.deepEqual(turns(svg, "hour"), [90]);
  assert.ok(svg.endsWith("</g>"));
  const plain = drawn(clock, { kind: "clock", clocks: [{ time: "3:00" }] }).svg;
  assert.equal(plain.includes("mirror"), false);
  // an asked clock's "?" is drawn outside the mirror, so that it reads
  const asked = drawn(clock, { kind: "clock", clocks: [{ ask: true, mirror: true }] }).svg;
  assert.ok(asked.indexOf("</g>", asked.indexOf('class="mirror"')) < asked.indexOf(">?</text>"));
  assert.equal(parts(asked, "hour"), 0);
});

test("a mirror shows the time turned back from 12", () => {
  for (const [time, seen] of [
    ["3:00", "9:00"],
    ["2:20", "9:40"],
    ["12:00", "12:00"],
    ["6:00", "6:00"],
    ["0:30", "11:30"],
    ["15:45", "8:15"],
    ["11:59", "12:01"],
  ] as const) {
    assert.equal(mirrored(time), seen, time);
    const real = angles(time);
    const shown = angles(seen);
    assert.equal((real.minute + shown.minute) % 360, 0, `${time}: minute hand`);
    assert.equal((real.hour + shown.hour) % 360, 0, `${time}: hour hand`);
  }
});

test("a mirrored clock is refused with digits, and its words say what the mirror shows", () => {
  const one = (c: Obj, more: Obj = {}): Obj => ({ kind: "clock", clocks: [c], ...more });
  assert.deepEqual(checked(clock, one({ time: "3:00", mirror: "yes" })), [
    "clocks[0].mirror: must be true or false",
  ]);
  assert.deepEqual(checked(clock, one({ time: "3:00", mirror: true, digital: true })), [
    "clocks[0].digital: a mirrored clock shows no digits; draw the clock as it is beside it for that",
  ]);
  assert.deepEqual(checked(clock, one({ time: "3:00", mirror: false, digital: true })), []);
  assert.equal(
    clock.describe(one({ time: "3:00", mirror: true })),
    "A clock with the numbers 1 to 12, seen in a mirror: its numbers are drawn back to front and run anticlockwise, 12 at the top, 3 on the left, 6 at the bottom and 9 on the right; its hands stand as an ordinary clock's do at 9:00: the minute hand points at 12, the hour hand points at 9, the places named as on an ordinary clock.",
  );
  assert.equal(
    clock.describe({
      kind: "clock",
      face: "ticks",
      clocks: [{ time: "2:20" }, { time: "2:20", mirror: true }],
    }),
    "2 clocks in a row, each with marks but no numbers. Clock 1: 2:20: the minute hand points at 4, the hour hand is between 2 and 3. Clock 2: seen in a mirror; its hands stand as an ordinary clock's do at 9:40: the minute hand points at 8, the hour hand is between 9 and 10, the places named as on an ordinary clock.",
  );
  assert.match(
    clock.describe(one({ ask: true, mirror: true }, { face: "quarters" })),
    /seen in a mirror: its numbers are drawn back to front, 12 at the top, 3 on the left, 6 at the bottom and 9 on the right; no hands, a question mark in the middle\.$/,
  );
});

test("the numbers of a face keep apart and inside its hour marks, at every size and in a mirror", () => {
  for (const face of ["numbers", "quarters"]) {
    for (let k = 1; k <= 6; k++) {
      for (const mirror of [false, true]) {
        const clocks = Array.from({ length: k }, () => ({ time: "4:00", mirror }));
        const { svg } = drawn(clock, { kind: "clock", face, clocks });
        const at = `${face}, ${k} clocks${mirror ? ", mirrored" : ""}`;
        const rims = [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/g)].map(
          (m) => ({ x: Number(m[1]), y: Number(m[2]), r: Number(m[3]) }),
        );
        const groups = [...svg.matchAll(/<g class="numbers">(.*?)<\/g>/g)];
        assert.equal(groups.length, k, at);
        for (const [g, group] of groups.entries()) {
          // A face's outer circle, then its white inner one; the numbers stand inside the marks.
          const rim = rims[3 * g] ?? rims[0]!;
          const inner = rims.find((c) => c.x === rim.x && c.y === rim.y && c.r < rim.r)!;
          const boxes = [
            ...group[1]!.matchAll(/x="([\d.]+)" y="([\d.]+)" font-size="([\d.]+)"[^>]*>(\d+)</g),
          ].map((m) => {
            const size = Number(m[3]);
            // A digit is about 0.56 of the size wide and 0.72 tall, the box round its middle.
            const w = m[4]!.length * 0.56 * size;
            return { x: Number(m[1]), y: Number(m[2]) - 0.36 * size, w, h: 0.72 * size, n: m[4] };
          });
          assert.equal(boxes.length, face === "numbers" ? 12 : 4, at);
          for (const [i, a] of boxes.entries()) {
            const reach = Math.hypot(
              Math.abs(a.x - rim.x) + a.w / 2,
              Math.abs(a.y - rim.y) + a.h / 2,
            );
            assert.ok(
              reach < inner.r - Math.max(6, rim.r * 0.11),
              `${at}: ${a.n} reaches the marks`,
            );
            for (const b of boxes.slice(i + 1)) {
              const apart = Math.max(
                Math.abs(a.x - b.x) - (a.w + b.w) / 2,
                Math.abs(a.y - b.y) - (a.h + b.h) / 2,
              );
              assert.ok(apart >= 4, `${at}: ${a.n} and ${b.n} are ${apart.toFixed(1)} px apart`);
            }
          }
        }
      }
    }
  }
});

/** contrast is the WCAG contrast ratio of two colours "#rrggbb". */
function contrast(a: string, b: string): number {
  const light = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

/** shape reads a hand of a class: its fill, its width at the middle and its reach from the middle. */
function shape(svg: string, name: string): { fill: string; width: number; reach: number } {
  const m = new RegExp(
    `<path d="M([\\d.]+) [\\d.]+L[\\d.]+ [\\d.]+Q[\\d.]+ ([\\d.]+) [\\d.]+ [\\d.]+L([\\d.]+) [^"]*" fill="([^"]+)"[^>]*rotate\\([-\\d.]+ [\\d.]+ ([\\d.]+)\\)" class="${name}"`,
  ).exec(svg)!;
  return { fill: m[4]!, width: Number(m[3]) - Number(m[1]), reach: Number(m[5]) - Number(m[2]) };
}

test("the hour hand is shorter, wider and of its own colour, and the numbers lie over both hands", () => {
  assert.ok(contrast(hourColor, "#ffffff") >= 3, "hour hand against the face");
  assert.ok(contrast(hourColor, ink) >= 3, "hour hand against the minute hand");
  for (const face of ["numbers", "quarters", "ticks"])
    for (const k of [1, 4, 6]) {
      const clocks = Array.from({ length: k }, (_, i) => ({ time: `${i + 5}:30` }));
      const { svg } = drawn(clock, { kind: "clock", face, clocks });
      const hour = shape(svg, "hour");
      const minute = shape(svg, "minute");
      const at = `${face}, ${k} clocks`;
      assert.equal(hour.fill, hourColor, at);
      assert.equal(minute.fill, ink, at);
      assert.ok(
        hour.reach < minute.reach * 0.65,
        `${at}: hour ${hour.reach}, minute ${minute.reach}`,
      );
      assert.ok(
        hour.width >= minute.width * 2.5,
        `${at}: hour ${hour.width}, minute ${minute.width}`,
      );
      if (face === "ticks") continue;
      // Each number has a white rim and is drawn after the hands, so the 6 shows at half past.
      assert.ok(svg.lastIndexOf('class="minute"') < svg.lastIndexOf('<g class="numbers">'), at);
      assert.equal(
        svg.split('stroke="#ffffff" stroke-width="4"').length - 1,
        k * (face === "numbers" ? 12 : 4),
        at,
      );
    }
});

const ru = new Tongue("ru");

/** The words of the example clocks' labels in Russian. */
const texts = {
  start: "начало",
  end: "конец",
  Start: "Начало",
  End: "Конец",
  Tea: "чай",
  Milk: "молоко",
  leaves: "отходит",
  arrives: "приходит",
  mirror: "зеркало",
  set: "поставили",
  shows: "показывают",
  real: "на самом деле",
  noon: "полдень",
  now: "сейчас",
  next: "потом",
  from: "с",
  to: "до",
  later: "позже",
  Cy: "Сай",
  Lee: "Ли",
};

test("the words of a clock in Russian say where each hand points", () => {
  assert.equal(
    clock.describe({ kind: "clock", clocks: [{ time: "2:30" }] }, ru),
    "Часы с цифрами от 1 до 12 показывают 2:30: минутная стрелка указывает на 6, часовая стрелка — посередине между 2 и 3.",
  );
  assert.equal(
    clock.describe(
      { kind: "clock", face: "ticks", clocks: [{ time: "6:22", label: "A", digital: true }] },
      ru,
    ),
    "Часы A с делениями без цифр показывают 6:22: минутная стрелка — между 4 и 5, на 22-й минуте, часовая стрелка — между 6 и 7; под часами время цифрами, 6:22.",
  );
  assert.equal(
    clock.describe(
      {
        kind: "clock",
        face: "quarters",
        clocks: [
          { time: "11:00", label: "Tom" },
          { time: "9:00", label: "start" },
          { ask: true, digital: true },
          { time: "1:00" },
          { time: "2:00" },
        ],
      },
      new Tongue("ru", texts),
    ),
    "Пятеро часов в 2 ряда, по рядам, слева направо, все только с цифрами 12, 3, 6 и 9. Часы Тома показывают 11:00: минутная стрелка указывает на 12, часовая стрелка указывает на 11. Часы «начало» показывают 9:00: минутная стрелка указывает на 12, часовая стрелка указывает на 9. Часы 3: стрелок нет, в середине знак вопроса, а под часами вместо цифр знак ?. Часы 4 показывают 1:00: минутная стрелка указывает на 12, часовая стрелка указывает на 1. Часы 5 показывают 2:00: минутная стрелка указывает на 12, часовая стрелка указывает на 2.",
  );
});

test("the words of a mirrored clock in Russian say what the mirror shows", () => {
  assert.equal(
    clock.describe({ kind: "clock", clocks: [{ time: "3:00", mirror: true }] }, ru),
    "Часы с цифрами от 1 до 12, в зеркале: цифры нарисованы зеркально и идут против часовой стрелки, 12 сверху, 3 слева, 6 снизу и 9 справа; стрелки стоят так, как у обычных часов в 9:00: минутная стрелка указывает на 12, часовая стрелка указывает на 9, места названы как на обычных часах.",
  );
  assert.equal(
    clock.describe(
      {
        kind: "clock",
        face: "quarters",
        clocks: [{ ask: true, mirror: true }, { time: "1:00" }],
      },
      ru,
    ),
    "Двое часов в ряд, все только с цифрами 12, 3, 6 и 9. Часы 1 в зеркале: цифры нарисованы зеркально, 12 сверху, 3 слева, 6 снизу и 9 справа; стрелок нет, в середине знак вопроса. Часы 2 показывают 1:00: минутная стрелка указывает на 12, часовая стрелка указывает на 1.",
  );
  assert.match(
    clock.describe({ kind: "clock", face: "ticks", clocks: [{ time: "10:30", mirror: true }] }, ru),
    /^Часы с делениями без цифр, в зеркале; стрелки стоят так, как у обычных часов в 1:30:/,
  );
});

test("every example of clocks has its words in Russian, in the picture and in its text", () => {
  for (const [i, scene] of examples("clock").entries()) {
    const said = render(scene, noto, { lang: "ru", texts });
    assert.deepEqual(latin(said.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(said.svg).join(" ")), [], `example ${i + 1}`);
  }
  const drawnRu = render(examples("clock")[7], noto, { lang: "ru", texts }).svg;
  assert.match(drawnRu, />чай<\/text>/);
  assert.match(drawnRu, />молоко<\/text>/);
});

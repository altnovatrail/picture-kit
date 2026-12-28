import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { workOf } from "../src/kinds/column.ts";
import type { Obj } from "../src/read.ts";
import { check, render, SceneError } from "../src/render.ts";
import { prove } from "../src/solve/index.ts";

/** divided is the scene of a division: the three numbers, and the work below the first. */
const divided = (shared: string, divisor: string, answer: string, more: Obj = {}) => ({
  kind: "column",
  operator: "÷",
  operands: [shared, divisor],
  result: answer,
  ...more,
});
const full = divided("8*4", "12", "7*", { partials: ["84", "2*"], rests: ["*4"] });

test("a division stands on one line, and its work below the number shared, in its columns", () => {
  const { svg, width } = render(full, noto);
  const digits = [
    ...svg.matchAll(/<text x="([^"]*)" y="([^"]*)"[^>]*font-size="30"[^>]*>(\d)</g),
  ].map((m) => ({ x: Number(m[1]), y: Number(m[2]), d: m[3] }));
  assert.deepEqual(digits.map(({ d }) => d).join(""), "8412784" + "42");
  const top = digits[0]!;
  assert.ok(digits.slice(0, 5).every(({ y }) => y === top.y));
  // 84 stands under the 8 and the star, the 4 of the rest and the 2 of the last 2* one column on.
  assert.deepEqual(
    digits.slice(5).map(({ x }) => (x - top.x) / 46),
    [0, 1, 2, 1],
  );
  assert.equal(svg.split('class="sign"').length - 1, 4);
  assert.equal(svg.split('stroke-width="3"').length - 1, 1, "one line, above the rest");
  const widest = render(
    divided("****", "**", "**", { partials: ["***", "***"], rests: ["***"] }),
    noto,
  );
  assert.ok(width < widest.width && widest.width <= 640);
  // With no work the line starts at the margin, no room kept for a minus sign.
  const line = render(divided("8*4", "12", "7*"), noto);
  assert.equal(line.width, width - 26);
  assert.equal(line.svg.split('class="sign"').length - 1, 2);
  assert.ok(
    render(divided("84", "12", "*", { partials: ["84"] }), noto).height < render(full, noto).height,
  );
});

test("the words tell the line and the work in English and Russian, and nothing worked out", () => {
  assert.equal(
    render(full, noto).alt,
    "A division written on one line: the number shared, a division sign, the divisor, an equals sign and the answer. The number shared: 8, a star, 4. The divisor: 1, 2. The answer: 7, a star. Below the number shared, in its columns, the work from the top, a minus sign at the left of each number taken away: taken away: 8, 4; a line; left, with the next digit brought down: a star, 4; taken away: 2, a star.",
  );
  assert.equal(
    render(full, noto, { lang: "ru" }).alt,
    "Деление, записанное в строку: делимое, знак деления, делитель, знак равенства, частное. Делимое: 8, звёздочка, 4. Делитель: 1, 2. Частное: 7, звёздочка. Под делимым, в его столбцах, запись деления сверху вниз, слева от каждого вычитаемого знак минус: вычитаемое: 8, 4; черта; остаток со снесённой цифрой: звёздочка, 4; вычитаемое: 2, звёздочка.",
  );
  assert.equal(
    render(divided("A5", "5", "1A"), noto).alt,
    "A division written on one line: the number shared, a division sign, the divisor, an equals sign and the answer. The number shared: the letter A, 5. The divisor: 5. The answer: 1, the letter A.",
  );
});

test("each limit of a division refuses with its path and what to write instead", () => {
  const cases: [unknown, string[]][] = [
    [divided("8", "2", "4"), ["operands[0]: the number shared has at least 2 cells"]],
    [divided("1234567", "2", "4"), ["operands[0]: at most 6 cells"]],
    [divided("864", "123", "4"), ["operands[1]: at most 2 cells"]],
    [divided("86400", "2", "43200"), ["result: at most 4 cells"]],
    [divided("12", "3", "***"), ["result: the answer has no more cells than the number shared"]],
    [
      divided("86400", "12", "7200"),
      [
        "operands: the number shared, the divisor and the answer take 11 cells; at most 8, so that the line fits a phone",
      ],
    ],
    [{ ...full, operands: ["864", "12", "2"] }, ["operands: a quotient has 2 numbers"]],
    [{ ...full, operands: ["864"] }, ["operands: must hold at least 2"]],
    [
      divided("864", "12", "72", { rests: ["24"] }),
      ["rests: a division shows them with its partials, or neither"],
    ],
    [
      divided("864", "12", "72", { partials: ["84"] }),
      [
        "partials: must be a list of 2 rows, one for each digit of the answer",
        "rests: must be a list of 1 row, one for each digit of the answer but the last",
      ],
    ],
    [
      divided("864", "12", "72", { partials: ["084", "24"], rests: ["+4"] }),
      [
        "partials[0]: at most 2 cells, for it stands in the columns of the number shared",
        'rests[0]: "+" is not a cell; a row holds digits, letters, "_" for an empty box, "*" for a star and "?" for the digit asked',
      ],
    ],
    [
      divided("816", "4", "204", { partials: ["8", "0", "16"], rests: ["1", "16"] }),
      [
        "result: a 0 in the answer takes nothing away, and a division with partials has no row for that step",
      ],
    ],
    [
      { kind: "column", operator: "×", operands: ["12", "3"], result: "36", rests: ["1"] },
      ["rests: only a division has rests"],
    ],
    [
      { kind: "column", operator: "+", operands: ["12", "3"], result: "15", partials: ["1"] },
      ["partials: only a product or a division has partials"],
    ],
    // Rows that are no list are refused where none are wanted too.
    ...[0, "24", {}, null].map((rests): [unknown, string[]] => [
      divided("84", "12", "7", { partials: ["84"], rests }),
      ["rests: must be a list of 0 rows, one for each digit of the answer but the last"],
    ]),
    [
      divided("0_", "08", "07"),
      ["operands[0]", "operands[1]", "result"].map(
        (path) => `${path}: a number of two or more digits does not start with 0`,
      ),
    ],
    [
      divided("864", "12", "72", { partials: ["84", "024"], rests: ["02*"] }),
      [
        "partials[1]: a number of two or more digits does not start with 0",
        "rests[0]: a number of two or more digits does not start with 0",
      ],
    ],
    [divided("8A", "2", "4*", { carries: "1." }), ["carries: only a sum shows carries"]],
    [
      divided("84", "2", "4*", { masks: { A: "fruit.apple" } }),
      ["masks.A: no row holds the letter A"],
    ],
  ];
  for (const [scene, want] of cases) assert.deepEqual(check(scene), want, JSON.stringify(scene));
});

test("the facts of a division are its numbers and every row of its work", () => {
  const facts = { operands: ["864", "12"], result: "72", partials: ["84", "24"], rests: ["24"] };
  const wrong = (more: object) => check({ ...full, facts: { ...facts, ...more } });
  assert.deepEqual(wrong({}), []);
  assert.deepEqual(wrong({ operands: ["874", "12"] }), [
    "facts: 874 ÷ 12 is not 72, since 72 × 12 is 864",
  ]);
  assert.deepEqual(wrong({ rests: ["14"] }), [
    "facts.rests[0]: the division leaves, with the next digit brought down, 24, not 14",
  ]);
  assert.deepEqual(wrong({ partials: ["84", "25"] }), [
    "facts.partials[1]: the division takes away 24, not 25",
  ]);
  assert.deepEqual(wrong({ rests: undefined }), ["facts.rests: must be a list"]);
  const zero = divided("840", "12", "7*", { partials: ["84", "*"], rests: ["*"] });
  assert.deepEqual(
    check({
      ...zero,
      facts: { operands: ["840", "12"], result: "70", partials: ["84", "0"], rests: ["0"] },
    }),
    [
      "facts.result: a 0 in the answer takes nothing away, and a division with partials has no row for that step",
    ],
  );
  const one = divided("*4", "12", "7", { partials: ["84"], rests: [] });
  const told = { operands: ["84", "12"], result: "7", partials: ["84"] };
  assert.deepEqual(check({ ...one, facts: told }), []);
  assert.deepEqual(check({ ...one, facts: { ...told, rests: [] } }), []);
  assert.deepEqual(check({ ...one, facts: { ...told, rests: ["1"] } }), [
    "facts.rests: the scene shows no rests",
  ]);
  assert.deepEqual(workOf("864", 12, "72"), { partials: [84, 24], rests: [24] });
});

const answer = (scene: unknown, question: unknown) => {
  const proof = prove("column", scene, question);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown) => {
  try {
    prove("column", scene, question);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};

test("the questions read a division, its answer, its work and every row", () => {
  assert.deepEqual(prove("column", divided("8*4", "12", "7*"), { ask: "number", row: 0 }), {
    proved: true,
    answer: { number: 864 },
    reads: ["operands[0]", "operands[1]", "result"],
  });
  assert.deepEqual(prove("column", full, { ask: "number", row: "result" }), {
    proved: true,
    answer: { number: 72 },
    reads: ["operands[0]", "operands[1]", "partials[0]", "partials[1]", "rests[0]", "result"],
  });
  // 6, 2, 4 and 2: the stars of the number shared, of the answer, of the last partial and the rest.
  assert.deepEqual(answer(full, { ask: "hidden-sum" }), { number: 14 });
  assert.deepEqual(answer(full, { ask: "fillings" }), { number: 1 });
  assert.deepEqual(answer(divided("91", "?", "13"), { ask: "digit" }), { number: 7 });
  assert.deepEqual(answer(divided("A5", "5", "1A"), { ask: "fillings" }), { number: 1 });
  assert.deepEqual(answer(divided("A5", "5", "1A"), { ask: "letter", letter: "A" }), { number: 9 });
  assert.deepEqual(answer(divided("9*", "*", "1*"), { ask: "number", row: 1 }), {
    proved: false,
    candidates: [5, 6, 7, 8, 9].map((number) => ({ number })),
    why: "the fillings that hold make the row 5 or 6 or 7 or 8 or 9",
    reads: ["operands[0]", "operands[1]", "result"],
  });
  assert.equal(
    (answer(divided("85", "12", "*"), { ask: "number", row: "result" }) as { why: string }).why,
    "no filling makes the column hold",
  );
});

test("a division whose work some filling gives a step of 0 is refused", () => {
  // 612 ÷ 3 is 204, whose step of 0 some write and some do not.
  const loose = divided("*1*", "3", "***", { partials: ["*", "*", "**"], rests: ["*", "1*"] });
  assert.deepEqual(refused(loose, { ask: "fillings" }), [
    "result: a filling gives the answer a 0, a step some write a row for and some do not; show more of the cells",
  ]);
  assert.deepEqual(answer(divided("61*", "3", "2*4"), { ask: "number", row: 0 }), {
    number: 612,
  });
});

test("the fillings of a division are those of trying every number", () => {
  let x = 5;
  const roll = (n: number) => {
    x = (x * 48271) % 2147483647;
    return x % n;
  };
  const written = (divisor: number, result: number) => {
    const shared = String(divisor * result);
    const { partials, rests } = workOf(shared, divisor, String(result));
    return [shared, String(divisor), ...[...partials, ...rests].map(String), String(result)];
  };
  const seen = { one: 0, more: 0, work: 0 };
  for (let k = 0; k < 120; k++) {
    const divisor = 2 + roll(30);
    const result = 11 + roll(80);
    if (result % 10 === 0) continue;
    const real = written(divisor, result);
    const work = roll(2) === 1;
    const rows = real.map((row) => [...row].map((d) => (roll(5) < 3 ? "*" : d)).join(""));
    if (real[0]!.length + real[1]!.length + 2 > 8 || !rows.join("").includes("*")) continue;
    const shown = work ? rows : [rows[0]!, rows[1]!, rows.at(-1)!];
    const fits: string[][] = [];
    for (let d = 1; d <= 99; d++)
      for (let q = 10; q <= 99; q++) {
        const all = written(d, q);
        const mine = work ? all : [all[0]!, all[1]!, all.at(-1)!];
        if (mine.every((row, i) => new RegExp(`^${shown[i]!.replaceAll("*", "\\d")}$`).test(row)))
          fits.push(mine);
      }
    const scene = divided(
      shown[0]!,
      shown[1]!,
      shown.at(-1)!,
      work ? { partials: rows.slice(2, 4), rests: [rows[4]!] } : {},
    );
    if (work && fits.some((f) => f.at(-1)!.includes("0"))) {
      assert.match(refused(scene, { ask: "fillings" })[0]!, /gives the answer a 0/);
      continue;
    }
    assert.deepEqual(answer(scene, { ask: "fillings" }), { number: fits.length }, shown.join(" "));
    seen[fits.length === 1 ? "one" : "more"]++;
    if (work) seen.work++;
    if (!shown[0]!.includes("*")) continue;
    const shares = new Set(fits.map((f) => Number(f[0])));
    const proof = prove("column", scene, { ask: "number", row: 0 });
    assert.equal(proof.proved, shares.size === 1);
    if (proof.proved) assert.deepEqual(proof.answer, { number: [...shares][0] });
  }
  assert.ok(seen.one > 10 && seen.more > 10 && seen.work > 10, JSON.stringify(seen));
});

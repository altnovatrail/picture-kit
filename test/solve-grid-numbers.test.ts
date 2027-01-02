import assert from "node:assert/strict";
import { test } from "node:test";
import { fill } from "../src/solve/whole-fill.ts";
import { asks, numbers } from "./asks.ts";
import { examples } from "./uses.ts";

const { answer, open, refused } = asks("grid");
const Q = { ask: true };
/** A grid from its rows, each written as its cells: a number, "?" , "." for an empty cell, "x" for none. */
const grid = (...rows: string[]) => ({
  kind: "grid",
  cells: rows.map((row) =>
    row.split(" ").map((c) => (c === "." ? "" : c === "x" ? null : c === "?" ? Q : c)),
  ),
});
/** seeded gives the same numbers on every run, each from 0 to below n. */
const seeded = (seed: number) => {
  let at = seed;
  return (n: number) => {
    at = (at * 48_271) % 2_147_483_647;
    return at % n;
  };
};

const windows = (want: string, scene: object, givens?: object) =>
  answer(scene, { ask: "from-windows", want }, givens);

test("from-windows works out what the sums of windows fix", () => {
  const row = (size: number[], sum?: number) => ({ size, ...(sum === undefined ? {} : { sum }) });
  assert.deepEqual(windows("window", grid("7 . 2 . . . . 5"), { windows: [row([1, 3])] }), {
    number: 14,
  });
  assert.deepEqual(windows("asked", grid("9 . 4", ". . .", "7 . ?"), { windows: [row([2, 2])] }), {
    number: 2,
  });
  const wide = grid("9 . . . 12", ". . . . .", "4 . . . ?");
  assert.deepEqual(windows("asked", wide, { windows: [row([2, 2])] }), { number: 7 });
  assert.deepEqual(
    windows("asked", grid(". . ? . ."), { windows: [row([1, 3], 12), row([1, 4], 17)] }),
    { number: 2 },
  );
  assert.deepEqual(windows("all", grid("5 . . . . . . . . ."), { windows: [row([1, 3], 14)] }), {
    number: 47,
  });
  const four = (first: string, last = ".") =>
    grid(`${first} . . ${last}`, ". . . .", ". . . .", `${last} . . ${last}`);
  assert.deepEqual(
    windows("asked", four("?"), { windows: [{ ...row([1, 3], 12), turned: true }], all: 67 }),
    { number: 7 },
  );
  assert.deepEqual(
    windows("asked", four("?", "?"), {
      windows: [{ ...row([1, 4], 30), turned: true }],
      diagonals: 30,
    }),
    { number: 30 },
  );
  assert.deepEqual(
    windows("asked", grid(". . ?", ". 5 .", "? . ."), { windows: [row([2, 2], 20)], all: 47 }),
    { number: 12 },
  );
  const five = grid(". . . . .", ". . . . .", ". . ? . .", ". . . . .", ". . . . .");
  const parts = [
    { from: [3, 1], to: [3, 5], sum: 35 },
    { from: [1, 3], to: [5, 3], sum: 29 },
  ];
  assert.deepEqual(windows("asked", five, { windows: [row([3, 3], 51)], parts, all: 133 }), {
    number: 7,
  });
});

test("from-windows reads the sums beside the rows and the columns", () => {
  const scene = {
    ...grid("1 . ?", ". . .", ". 4 ."),
    rightLabels: ["6", "15", "24"],
    bottomLabels: ["12", "15", "18"],
  };
  // The rest of the grid is 1 2 3, 4 9 2, 7 4 13 among others, but the corner is not fixed.
  assert.equal(open(scene, { ask: "from-windows", want: "asked" }).length, 2);
  assert.deepEqual(windows("all", { ...grid("1 . .", ". . ."), rightLabels: ["6", "15"] }), {
    number: 21,
  });
});

test("from-windows agrees with trying every filling", () => {
  const next = seeded(7);
  const size = { windows: [{ size: [1, 2] }, { size: [2, 1] }] };
  let proved = 0;
  for (let k = 0; k < 60; k++) {
    const sums = size.windows.map((w) => ({ ...w, sum: 2 + next(5) }));
    const cells = Array.from({ length: 6 }, () => (next(4) === 0 ? String(next(4)) : "."));
    cells[next(6)] = "?";
    const asked = cells.indexOf("?");
    const fits = new Set<number>();
    for (let code = 0; code < 7 ** 6; code++) {
      const v = Array.from({ length: 6 }, (_, i) => Math.floor(code / 7 ** i) % 7);
      if (cells.some((c, i) => c !== "." && c !== "?" && Number(c) !== v[i])) continue;
      if ([0, 1, 3, 4].some((i) => v[i]! + v[i + 1]! !== sums[0]!.sum)) continue;
      if ([0, 1, 2].some((i) => v[i]! + v[i + 3]! !== sums[1]!.sum)) continue;
      fits.add(v[asked]!);
    }
    const scene = grid(cells.slice(0, 3).join(" "), cells.slice(3).join(" "));
    const q = { ask: "from-windows", want: "asked" };
    if (fits.size === 0) assert.deepEqual(open(scene, q, { windows: sums }), []);
    else if (fits.size > 1) assert.equal(open(scene, q, { windows: sums }).length, 2);
    else if (cells.some((c) => c !== "." && c !== "?")) {
      proved++;
      assert.deepEqual(answer(scene, q, { windows: sums }), { number: [...fits][0] });
    }
  }
  assert.ok(proved > 5);
});

test("from-windows has no answer where the sums contradict, and settles nothing it cannot prove", () => {
  const q = { ask: "from-windows", want: "asked" };
  // The first and the fourth of a row are the same where every three make one sum.
  assert.deepEqual(open(grid("3 . . 4 ?"), q, { windows: [{ size: [1, 3], sum: 12 }] }), []);
  // The sums fix it at -2, and no whole number from 0 stands there.
  assert.deepEqual(open(grid("9 5 ?"), q, { windows: [{ size: [1, 3], sum: 12 }] }), []);
  assert.deepEqual(open(grid("? . 5"), q, { windows: [{ size: [1, 3], sum: 12 }] }), numbers(1, 3));
  // Only numbers from 0 leave one value, which the sums alone do not fix.
  assert.deepEqual(open(grid("? . 5"), q, { windows: [{ size: [1, 3], sum: 5 }] }), []);
});

test("from-windows refuses givens that do not fit the grid, and what it does not read", () => {
  const q = { ask: "from-windows", want: "asked" };
  const no = (givens: object | undefined, scene: object = grid("? . .", ". . ."), question = q) =>
    refused(scene, question, givens);
  assert.match(no(undefined), /no sum is told/);
  assert.match(no({ windows: [{ size: [3, 1] }] }), /a window of 3 by 1 fits nowhere in 2 by 3/);
  assert.match(no({ windows: [{ size: [1, 3], turned: true }] }), /turned, 3 by 1, fits nowhere/);
  assert.match(no({ windows: [{ size: [2, 2], turned: true }] }), /a square window is the same/);
  assert.match(
    no({ windows: [{ size: [1, 1] }, 5] }),
    /one cell is no window.*\n.*must be a window/,
  );
  const pairOf = (sum?: number) => ({ size: [1, 2], ...(sum === undefined ? {} : { sum }) });
  const part = (from: number[], to: number[], sum = 5) => ({ from, to, sum });
  const very = (path: string, other: string) =>
    `givens.${path}: a sum of givens.${other} is of the very same cells`;
  assert.equal(no({ windows: [pairOf(5), pairOf(5)] }), very("windows[1]", "windows[0]"));
  assert.equal(
    no({ windows: [pairOf(5), { size: [2, 1], turned: true, sum: 5 }] }),
    very("windows[1]", "windows[0]"),
  );
  assert.equal(
    no({ windows: [pairOf()], parts: [part([1, 1], [1, 2])] }, grid(". . .", ". . ."), {
      ...q,
      want: "window",
    }),
    very("parts[0]", "windows[0]"),
  );
  assert.equal(
    no({ parts: [part([1, 1], [2, 2]), part([1, 1], [2, 2])] }),
    very("parts[1]", "parts[0]"),
  );
  const told = (path: string) => `givens.${path}: tells what the question asks`;
  assert.equal(no({ parts: [part([1, 1], [1, 1])] }), told("parts[0]"));
  assert.equal(no({ parts: [part([1, 1], [1, 2])] }, grid("? ? .", ". . .")), told("parts[0]"));
  assert.equal(
    no({ parts: [part([1, 1], [2, 3])] }, grid(". . .", ". . ."), { ...q, want: "all" }),
    told("parts[0]"),
  );
  assert.match(no({ diagonals: 5 }), /only a square grid/);
  assert.match(no({ parts: [{ from: [2, 2], to: [1, 3], sum: 1 }, 4] }), /below and right of from/);
  assert.match(no({ all: 5 }, grid("1 2", "3 4")), /1 to 6 "\?", and it has 0/);
  assert.match(no({ all: 5 }, grid(". x", "? 4")), /is left out of the board/);
  assert.match(no({ all: 5 }, { ...grid("? ."), walls: "all" }), /walls: from-windows does not/);
  assert.match(no({ all: 5 }, { ...grid("? ."), rightLabels: ["a"] }), /must be the sum/);
  assert.match(no({ all: 5 }, grid("?", ".")), /2 to 10 columns/);
  assert.match(no({ all: 5 }, grid(". ."), { ...q, want: "all" }), /tells what the question asks/);
  assert.match(
    no({ windows: [{ size: [1, 2], sum: 5 }] }, grid(". ."), { ...q, want: "window" }),
    /"window" asks the sum of the one entry that has none, and there are 0/,
  );
  assert.match(refused(undefined, q, { all: 5 }), /reads a scene of grid, the table/);
  assert.match(no([] as never), /givens: must be an object/);
});

test("fill finds whole numbers that make sums, says none, or gives up in time", () => {
  const two = { least: [0, 0], most: [9, 9] };
  const even = {
    terms: [
      [0, 2],
      [1, 2],
    ] as const,
    value: 7,
  };
  assert.equal(fill([even], two), "none");
  const less = {
    terms: [
      [0, 1],
      [1, -2],
    ] as const,
    value: 3,
  };
  const found = fill([less], two);
  assert.ok(typeof found !== "string" && found[0]! - 2 * found[1]! === 3);
  const wide = Array.from({ length: 12 }, (_, i) => [i, 2] as const);
  const bounds = { least: wide.map(() => 0), most: wide.map(() => 1000) };
  assert.equal(fill([{ terms: wide, value: 4001 }], bounds), "unsure");
});

const each = (want: string, scene: object, givens?: object) =>
  answer(scene, { ask: "one-from-each", want }, givens);
const tied = ["7 12 9 14", "12 . . .", "4 . . .", "15 . . ."];

test("one-from-each finds the one total of a table, and a number of it", () => {
  const same = { same: "sum" };
  assert.deepEqual(each("total", grid(...tied), same), { number: 52 });
  assert.deepEqual(each("cell", grid(tied[0]!, "12 . ? .", tied[2]!, tied[3]!), same), {
    number: 14,
  });
  const exchanged = grid("16 2 3 4", "5 6 7 8", "9 10 11 12", "13 14 15 1");
  assert.deepEqual(each("most", exchanged), { number: 49 });
  assert.deepEqual(each("least", exchanged), { number: 19 });
  const product = grid("2 4 6", "3 . .", "5 . ?");
  assert.deepEqual(each("cell", product, { same: "product" }), { number: 15 });
  assert.deepEqual(each("total", grid("2 4 6", "3 . .", "5 . ."), { same: "product" }), {
    number: 180,
  });
  // A choice that is shown tells the total by itself, though the rows are not tied together.
  assert.deepEqual(each("total", grid("3 . .", ". 4 .", ". . 5"), same), { number: 12 });
});

test("one-from-each agrees with trying every table and every choice", () => {
  const next = seeded(11);
  for (let k = 0; k < 40; k++) {
    const shown = Array.from({ length: 9 }, () => (next(2) === 0 ? next(4) : undefined));
    const asked = shown.indexOf(undefined);
    if (asked < 0) continue;
    const found = { total: new Set<number>(), cell: new Set<number>() };
    // Rows from 0 up, the least of them 0, and columns: every table of small numbers.
    for (let code = 0; code < 7 ** 6; code++) {
      const v = Array.from({ length: 6 }, (_, i) => Math.floor(code / 7 ** i) % 7);
      if (Math.min(v[0]!, v[1]!, v[2]!) > 0) continue;
      const cell = (i: number) => v[Math.floor(i / 3)]! + v[3 + (i % 3)]!;
      if (shown.some((s, i) => s !== undefined && s !== cell(i))) continue;
      found.total.add(v.reduce((a, b) => a + b, 0));
      found.cell.add(cell(asked));
    }
    for (const want of ["total", "cell"] as const) {
      const cells = shown.map((s, i) => s ?? (want === "cell" && i === asked ? "?" : "."));
      const scene = grid(...[0, 3, 6].map((i) => cells.slice(i, i + 3).join(" ")));
      const q = { ask: "one-from-each", want };
      const fits = found[want];
      if (fits.size === 1)
        assert.deepEqual(answer(scene, q, { same: "sum" }), { number: [...fits][0] });
      else assert.equal(open(scene, q, { same: "sum" }).length >= 2, fits.size > 1);
    }
  }
});

test("one-from-each proves nothing that the table leaves open or contradicts", () => {
  const q = { ask: "one-from-each", want: "total" };
  assert.deepEqual(open(grid("1 2 3", "2 . .", ". . ."), q, { same: "sum" }), numbers(6, 7, 8));
  assert.deepEqual(open(grid("1 2 3", "2 4 .", "3 . ."), q, { same: "sum" }), []);
  // Three times two thirds: the second row's second number would be no whole one.
  assert.deepEqual(open(grid("3 2 1", "2 . .", "3 . ."), q, { same: "product" }), []);
  assert.deepEqual(open(grid("1 2 3", "2 . .", ". . ."), q, { same: "product" }), numbers(12, 24));
  const large = grid("9999 9999 9999", "9999 . .", "9999 . .");
  assert.deepEqual(open(large, q, { same: "product" }), []);
});

test("one-from-each refuses a table it cannot read", () => {
  const q = { ask: "one-from-each", want: "total" };
  const no = (scene: object, givens?: object, want = "total") =>
    refused(scene, { ...q, want }, givens);
  assert.match(no(grid("1 2 3", "4 5 6"), { same: "sum" }), /a square table of 3 to 8 rows/);
  assert.match(no(grid(...tied)), /givens\.same: must be one of sum, product/);
  assert.match(no(grid(...tied), { same: "sum" }, "most"), /there is no "most"/);
  assert.match(no(grid(...tied), undefined, "most"), /reads a number in every cell/);
  assert.match(no(grid(...tied), { same: "sum" }, "cell"), /a grid with 1 "\?", and it has 0/);
  assert.match(no(grid("0 1 2", "3 . .", "4 . ."), { same: "product" }), /the numbers are from 1/);
});

const beside = (want: string, scene: object, givens: object) =>
  answer(scene, { ask: "odd-neighbours", want }, givens);

test("odd-neighbours paints the cells in two colours", () => {
  const four = grid("x . . .", ". ? . .", ". . ? .", ". . . ?");
  const to = (n: number) => ({ from: 1, to: n });
  assert.deepEqual(beside("most", four, to(15)), { number: 36 });
  assert.deepEqual(beside("least", four, to(15)), { number: 12 });
  const three = (first: string, side = ".") => grid(`${first} ${side} .`, ". . .", ". . .");
  assert.deepEqual(beside("most", three(".", "?"), to(9)), { number: 8 });
  assert.deepEqual(beside("can", three("4"), to(9)), { truth: false });
  assert.deepEqual(beside("can", three("5"), to(9)), { truth: true });
  // Two parts that do not touch are painted each by itself.
  const parts = grid(". . x ?", "x x x x", ". x x x");
  assert.deepEqual(beside("most", parts, { numbers: [1, 3, 5, 8] }), { number: 5 });
});

test("odd-neighbours agrees with trying every order of the numbers", () => {
  const orders = (list: number[]): number[][] =>
    list.length === 0
      ? [[]]
      : list.flatMap((n, i) => orders(list.toSpliced(i, 1)).map((rest) => [n, ...rest]));
  const next = seeded(5);
  for (let k = 0; k < 40; k++) {
    const shape = Array.from({ length: 9 }, () => next(4) > 0);
    const places = shape.flatMap((s, i) => (s ? [i] : []));
    if (places.length < 3 || places.length > 7) continue;
    const told = Array.from({ length: places.length }, (_, i) => 3 * i + 1 + next(3));
    const shown = told[next(told.length)]!;
    const asked = [places[1]!, places[2]!];
    const sums: number[] = [];
    for (const order of orders(told)) {
      const at = new Map(places.map((p, i) => [p, order[i]!]));
      if (at.get(places[0]!) !== shown) continue;
      const odd = places.every((p) =>
        [p % 3 < 2 ? p + 1 : -1, p + 3].every((n) => !at.has(n) || (at.get(p)! + at.get(n)!) % 2),
      );
      if (odd) sums.push(at.get(asked[0]!)! + at.get(asked[1]!)!);
    }
    const cells = (ask: boolean) =>
      shape.map((s, i) =>
        !s ? "x" : i === places[0] ? shown : ask && asked.includes(i) ? "?" : ".",
      );
    const scene = (ask: boolean) =>
      grid(
        ...[0, 3, 6].map((i) =>
          cells(ask)
            .slice(i, i + 3)
            .join(" "),
        ),
      );
    assert.deepEqual(beside("can", scene(false), { numbers: told }), { truth: sums.length > 0 });
    const q = { ask: "odd-neighbours", want: "most" };
    if (sums.length === 0) assert.deepEqual(open(scene(true), q, { numbers: told }), []);
    else {
      assert.deepEqual(answer(scene(true), q, { numbers: told }), { number: Math.max(...sums) });
      assert.deepEqual(beside("least", scene(true), { numbers: told }), {
        number: Math.min(...sums),
      });
    }
  }
});

test("odd-neighbours refuses numbers that do not fit the cells", () => {
  const q = { ask: "odd-neighbours", want: "can" };
  const no = (scene: object, givens: object, want = "can") =>
    refused(scene, { ...q, want }, givens);
  assert.match(
    no(grid(". .", ". ."), { from: 1, to: 5 }),
    /5 numbers are told, and the grid has 4/,
  );
  assert.match(no(grid("7 .", ". ."), { from: 1, to: 4 }), /shows 7, which is none of the numbers/);
  assert.match(no(grid("2 2", ". ."), { from: 1, to: 4 }), /stands elsewhere too/);
  assert.match(no(grid(". ."), { numbers: [3, 3] }), /3 is named twice/);
  assert.match(no(grid(". ."), { from: 1, numbers: [3, 4] }), /from and to, or numbers/);
  assert.match(no(grid(". ."), { from: 5, to: 4 }), /is below givens\.from/);
  assert.match(no(grid("? ."), { from: 1, to: 2 }), /with no "\?"/);
  assert.match(no(grid(". ."), { from: 1, to: 2 }, "most"), /1 to 8 "\?"/);
});

const marks = (...rows: string[]) => ({
  kind: "grid",
  cells: rows.map((row) => [...row].map((c) => (c === "1" ? { fill: "blue" } : ""))),
  rowLabels: ["A", "B", "C", "D", "E"].slice(0, rows.length),
  colLabels: [...rows[0]!].map((_, i) => String(i + 1)),
});

test("by-marks and same-marks compare the columns of a coloured table", () => {
  const coded = marks("0110101", "1010011", "1101001");
  const by = (on: string[]) => ({ ask: "by-marks", on });
  assert.deepEqual(answer(coded, by(["A", "C"])), { text: "2" });
  assert.deepEqual(answer(coded, by(["C", "B", "A"])), { text: "7" });
  const twins = marks("011001", "101001", "110100");
  assert.deepEqual(answer(twins, { ask: "same-marks" }), { text: "3 and 6" });
  assert.deepEqual(open(coded, { ask: "same-marks" }), []);
  assert.deepEqual(open(twins, by(["A", "B"])), [{ text: "3" }, { text: "6" }]);
  assert.deepEqual(open(twins, by(["A", "B", "C"])), []);
});

test("by-marks and same-marks refuse a table that is not of marks", () => {
  const twins = marks("011001", "101001", "110100");
  const no = (more: object, q: object = { ask: "same-marks" }, givens?: object) =>
    refused({ ...twins, ...more }, q, givens);
  assert.match(no({ rowLabels: undefined }), /rowLabels: same-marks names/);
  assert.match(no({ rowLabels: ["A", "A", "B"] }), /two labels are the same/);
  assert.match(
    no({}, { ask: "by-marks", on: ["A", "A", "F"] }),
    /named twice\n.*no row is labelled F/,
  );
  const cells: unknown[][] = twins.cells.map((row) => [...row]);
  cells[0]![0] = "5";
  cells[1]![1] = { fill: "red" };
  assert.match(no({ cells }), /empty or filled with a colour\n.*one colour, and the grid has 2/);
  const white = twins.cells.map((row) => row.map((c) => (c === "" ? "" : { fill: "white" })));
  assert.match(no({ cells: white }), /a white cell looks empty/);
  assert.match(no({}, undefined, { on: 1 }), /which takes none/);
  assert.match(refused(grid(". ."), { ask: "same-marks" }), /reads 2 to 5 rows/);
});

const ways = (givens: object, scene?: object) =>
  answer(scene, { ask: "how-many-fillings" }, givens);

test("how-many-fillings counts first the way that leaves fewer beginnings side by side", () => {
  const givens = { values: [1, 9], size: [5, 7], rows: { by: 7, left: 1 } };
  const start = performance.now();
  assert.deepEqual(open(undefined, { ask: "how-many-fillings" }, givens), []);
  assert.ok(performance.now() - start < 1000);
});

test("how-many-fillings counts the fillings that keep every rule", () => {
  const bits = { values: [0, 1] };
  const even = { by: 2, left: 0 };
  assert.deepEqual(ways({ ...bits, size: [3, 4], rows: even, cols: even }), { number: 64 });
  assert.deepEqual(ways({ ...bits, size: [1, 6], rows: even }), { number: 32 });
  assert.deepEqual(ways({ values: [0, 9], size: [1, 4], rows: { by: 10, left: 0 } }), {
    number: 1000,
  });
  const three = { rows: 1, cols: 3, sum: 12 };
  assert.deepEqual(ways({ values: [1, 9], size: [1, 7], blocks: three }), { number: 52 });
  const two = { rows: 2, cols: 2 };
  assert.deepEqual(ways({ ...bits, size: [4, 5], blocks: { ...two, ...even } }), { number: 256 });
  assert.deepEqual(ways({ ...bits, size: [4, 5], blocks: { ...two, sum: 2 } }), { number: 46 });
  // No filling keeps the rules, which is an answer too.
  assert.deepEqual(ways({ ...bits, cols: { sum: 1 } }, grid("1 .", "1 .")), { number: 0 });
});

test("how-many-fillings agrees with trying every filling", () => {
  const next = seeded(3);
  for (let k = 0; k < 40; k++) {
    const held = Array.from({ length: 8 }, () => ["x", "0", "1", "2"][next(12)] ?? ".");
    const [by, left, sum] = [2 + next(3), next(2), next(7)];
    const block = next(2) ? { rows: 2, cols: 2 } : { rows: 1, cols: 2 };
    const lines = [0, 1].map((r) => [0, 1, 2, 3].map((c) => 4 * r + c));
    const cols = [0, 1, 2, 3].map((c) => [c, c + 4]);
    const blocks = [0, 1, 2, 4, 5, 6].flatMap((i) => {
      if (block.rows === 2) return i < 4 ? [[i, i + 1, i + 4, i + 5]] : [];
      return [[i, i + 1]];
    });
    const there = (cells: number[]) => cells.filter((i) => held[i] !== "x");
    let count = 0;
    for (let code = 0; code < 3 ** 8; code++) {
      const v = Array.from({ length: 8 }, (_, i) => Math.floor(code / 3 ** i) % 3);
      if (held.some((h, i) => (h === "x" ? v[i] !== 0 : h !== "." && Number(h) !== v[i]))) continue;
      const made = (cells: number[]) => cells.reduce((all, i) => all + v[i]!, 0);
      if (lines.map(there).some((l) => l.length > 0 && made(l) % by !== left)) continue;
      if (cols.map(there).some((l) => l.length > 0 && made(l) > 4)) continue;
      if (blocks.filter((b) => there(b).length === b.length).some((b) => made(b) !== sum)) continue;
      count++;
    }
    // Every column makes at most 4 with 0 to 2 in two rows, so the rule of the columns is left out.
    const givens = { values: [0, 2], rows: { by, left }, blocks: { ...block, sum } };
    const scene = grid(held.slice(0, 4).join(" "), held.slice(4).join(" "));
    assert.deepEqual(ways(givens, scene), { number: count });
  }
});

test("how-many-fillings has no answer past a million ways, or where beginnings are too many", () => {
  const q = { ask: "how-many-fillings" };
  const rule = { by: 2, left: 0 };
  assert.deepEqual(open(undefined, q, { values: [0, 9], size: [2, 7], rows: rule }), []);
  const many = {
    values: [0, 9],
    size: [6, 7],
    rows: { by: 10, left: 0 },
    cols: { by: 10, left: 0 },
  };
  assert.deepEqual(open(undefined, q, many), []);
});

test("how-many-fillings refuses rules and grids it cannot read", () => {
  const q = { ask: "how-many-fillings" };
  const rows = { by: 2, left: 0 };
  const no = (givens: object, scene?: object) => refused(scene, q, { values: [0, 1], ...givens });
  assert.match(no({ size: [2, 2] }), /no rule is told/);
  assert.match(no({ rows }), /givens\.size: must be a list/);
  assert.match(no({ rows, size: [2, 2] }, grid(". .")), /the grid shows its size/);
  assert.match(no({ rows }, grid("? 5")), /with no "\?".*\n.*shows 5/);
  assert.match(no({ rows }, grid(". . . . . . . .")), /2 to 7 columns/);
  const fills = { kind: "grid", cells: [["", { fill: "red" }]] };
  assert.match(no({ rows }, fills), /does not read colours/);
  assert.match(no({ size: [2, 2], rows: 4 }), /must be a rule/);
  assert.match(no({ size: [2, 2], rows: { sum: 3, by: 2 } }), /either sum, or by and left/);
  assert.match(no({ size: [2, 2], rows: { sum: 3, left: 0 } }), /goes with by/);
  assert.match(no({ size: [2, 2], rows: { by: 3, left: 3 } }), /must be from 0 to 2/);
  assert.match(no({ size: [2, 2], blocks: { rows: 1, cols: 1, sum: 3 } }), /one cell is no block/);
  assert.match(no({ size: [2, 2], blocks: { rows: 3, cols: 1, sum: 3 } }), /must be from 1 to 2/);
  assert.match(no({ size: [2, 2], rows, values: [3, 3] }), /the second above the first/);
  assert.match(refused(examples("grid")[0], q, { values: [0, 1], rows }), /./);
});

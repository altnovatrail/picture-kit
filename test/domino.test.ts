import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { domino } from "../src/kinds/domino.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { colorNames } from "../src/style.ts";
import { drawnWords, latin } from "./uses.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  domino.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = domino.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

function attrsOf(svg: string, name: string): Record<string, number>[] {
  return [...svg.matchAll(new RegExp(`<\\w+ class="${name}"([^>]*)>`, "g"))].map((m) =>
    Object.fromEntries(
      [...m[1]!.matchAll(/([\w-]+)="([^"]*)"/g)].map((v) => [v[1]!, Number(v[2])]),
    ),
  );
}

type Box = { x: number; y: number; width: number; height: number };
const tilesOf = (svg: string) => attrsOf(svg, "tile") as unknown as Box[];
const pipsOf = (svg: string) => attrsOf(svg, "pip") as unknown as { cx: number; cy: number }[];

test("every half shows its number of pips, 0 to 9, inside it and centrally symmetric", () => {
  for (const upright of [false, true])
    for (let v = 0; v <= 9; v++) {
      const { svg } = drawn({ kind: "domino", layout: "row", upright, tiles: [[v, 9 - v]] });
      const [tile] = tilesOf(svg);
      const pips = pipsOf(svg);
      assert.equal(pips.length, 9, `${v} | ${9 - v}`);
      const halves = [pips.slice(0, v), pips.slice(v)];
      halves.forEach((half, i) => {
        // the centre of the half: the tile split across its length
        const cx = upright ? tile!.x + tile!.width / 2 : tile!.x + (tile!.width / 4) * (1 + 2 * i);
        const cy = upright
          ? tile!.y + (tile!.height / 4) * (1 + 2 * i)
          : tile!.y + tile!.height / 2;
        const at = half.map((p) => `${Math.round(p.cx - cx)},${Math.round(p.cy - cy)}`);
        const mirrored = half.map((p) => `${Math.round(cx - p.cx)},${Math.round(cy - p.cy)}`);
        assert.equal(new Set(at).size, half.length, `${v}: no two pips in one place`);
        assert.deepEqual([...at].sort(), [...mirrored].sort(), `${v}: symmetric`);
        for (const p of half) {
          assert.ok(Math.abs(p.cx - cx) < tile!.width / (upright ? 2 : 4), `${v}: inside its half`);
          assert.ok(
            Math.abs(p.cy - cy) < tile!.height / (upright ? 4 : 2),
            `${v}: inside its half`,
          );
        }
      });
    }
});

test("asks show a question mark and clouds hide their halves, one cloud each", () => {
  const { svg } = drawn({
    kind: "domino",
    layout: "row",
    tiles: [
      ["cloud", "cloud"],
      [0, "?"],
      ["?", 6],
      [3, "cloud"],
    ],
  });
  assert.equal(parts(svg, "tile"), 4);
  assert.equal(parts(svg, "pip"), 9);
  assert.equal(parts(svg, "cloud"), 3);
  assert.equal(svg.split(">?<").length - 1, 2);
});

test("a row stands apart, a chain touches end to end, and the widest keep to the width", () => {
  const nines = (k: number) => Array.from({ length: k }, () => [9, 9]);
  for (const [layout, upright, k] of [
    ["row", false, 5],
    ["row", true, 8],
    ["chain", false, 6],
  ] as const) {
    const { svg, width, height } = drawn({
      kind: "domino",
      layout,
      tiles: nines(k),
      ...(upright ? { upright } : {}),
    });
    const tiles = tilesOf(svg);
    assert.equal(tiles.length, k);
    assert.equal(parts(svg, "pip"), 18 * k);
    assert.ok(width <= 640 && height <= 640, `${layout}: ${width} × ${height}`);
    for (let i = 1; i < k; i++) {
      const space = tiles[i]!.x - (tiles[i - 1]!.x + tiles[i - 1]!.width);
      if (layout === "chain")
        assert.ok(Math.abs(space - 4) < 0.2, "touching, the outlines drawn 2 in");
      else assert.ok(space >= 12, `${space} apart`);
      assert.equal(tiles[i]!.y, tiles[0]!.y);
    }
  }
});

test("a ring runs round the edge of its rectangle, clockwise, the middle empty", () => {
  for (let k = 4; k <= 12; k++)
    for (const columns of [undefined, 3, k - 1]) {
      const scene = {
        kind: "domino",
        layout: "ring",
        tiles: Array.from({ length: k }, (_, i) => [i % 10, (i + 3) % 10]),
        ...(columns ? { columns } : {}),
      };
      const { svg, width, height } = drawn(scene);
      const tiles = tilesOf(svg);
      assert.equal(tiles.length, k);
      assert.ok(width <= 640 && height <= 640, `${k} ${columns}: ${width} × ${height}`);
      const x0 = Math.min(...tiles.map((t) => t.x));
      const y0 = Math.min(...tiles.map((t) => t.y));
      const x1 = Math.max(...tiles.map((t) => t.x + t.width));
      const y1 = Math.max(...tiles.map((t) => t.y + t.height));
      const across = columns ?? Math.ceil((k + 2) / 2);
      const h = (x1 - x0 + 4) / across;
      assert.ok(Math.abs((y1 - y0 + 4) / h - (k + 2 - across)) < 0.01, `${k} ${columns}: rows`);
      for (const t of tiles) {
        const edge =
          Math.abs(t.x - x0) < 0.01 ||
          Math.abs(t.y - y0) < 0.01 ||
          Math.abs(t.x + t.width - x1) < 0.01 ||
          Math.abs(t.y + t.height - y1) < 0.01;
        assert.ok(edge, `${k} ${columns}: a tile off the edge`);
        const inMiddle =
          t.x > x0 + h && t.x + t.width < x1 - h && t.y > y0 + h && t.y + t.height < y1 - h;
        assert.ok(!inMiddle);
      }
      // the first tile lies at the top-left corner, flat
      assert.ok(tiles[0]!.x === x0 && tiles[0]!.y === y0 && tiles[0]!.width > tiles[0]!.height);
    }
});

test("a ring turns each tile so that its first half comes first clockwise", () => {
  // three halves across, three down: the tiles run along the top, down the right, back along the bottom, up the left
  const { svg } = drawn({
    kind: "domino",
    layout: "ring",
    tiles: [
      [1, 2],
      [3, 4],
      [5, 6],
      [7, 8],
    ],
  });
  const pips = pipsOf(svg);
  const tiles = tilesOf(svg);
  const halfOf = (p: { cx: number; cy: number }) => {
    const t = tiles.findIndex(
      (b) => p.cx > b.x && p.cx < b.x + b.width && p.cy > b.y && p.cy < b.y + b.height,
    );
    const b = tiles[t]!;
    const second = b.width > b.height ? p.cx > b.x + b.width / 2 : p.cy > b.y + b.height / 2;
    return `${t}${second ? "b" : "a"}`;
  };
  const counts = new Map<string, number>();
  for (const p of pips) counts.set(halfOf(p), (counts.get(halfOf(p)) ?? 0) + 1);
  // top: 1 left of 2; right: 3 above 4; bottom: 5 right of 6, so drawn 6 then 5; left: 7 below 8
  assert.deepEqual(Object.fromEntries([...counts].sort()), {
    "0a": 1,
    "0b": 2,
    "1a": 3,
    "1b": 4,
    "2a": 6,
    "2b": 5,
    "3a": 8,
    "3b": 7,
  });
});

test("a grid puts each tile where its at says, flat or upright", () => {
  const { svg, width, height } = drawn({
    kind: "domino",
    layout: "grid",
    tiles: [
      { halves: [1, 2], at: [1, 1] },
      { halves: [3, 4], at: [1, 3], upright: true },
      { halves: [5, 6], at: [3, 1] },
    ],
  });
  const [a, b, c] = tilesOf(svg);
  const h = a!.width / 2 + 2;
  assert.equal(a!.height, h - 4);
  assert.equal(b!.x - a!.x, 2 * h);
  assert.equal(b!.y, a!.y);
  assert.equal(b!.height, 2 * h - 4);
  assert.equal(c!.y - a!.y, 2 * h);
  assert.equal(c!.x, a!.x);
  assert.equal(width, 3 * h + 24);
  assert.equal(height, 3 * h + 24);
  const full = Array.from({ length: 20 }, (_, i) => ({
    halves: [9, 9],
    at: [1 + Math.floor(i / 2), 1 + (i % 2) * 5],
  }));
  const big = drawn({ kind: "domino", layout: "grid", tiles: full });
  assert.equal(parts(big.svg, "pip"), 360);
  assert.ok(big.width <= 640 && big.height <= 640);
});

const row = { kind: "domino", layout: "row", tiles: [[1, 2]] };
const grid = { kind: "domino", layout: "grid", tiles: [{ halves: [1, 2], at: [1, 1] }] };
const pairs = (k: number) => Array.from({ length: k }, () => [1, 2]);

test("each limit refuses with its path and what to write instead", () => {
  const cases: [Obj, string[]][] = [
    [{ ...row, size: 2 }, ["scene.size: not a member of this kind"]],
    [{ ...row, layout: "line" }, ["layout: must be one of row, chain, ring, grid"]],
    [{ ...row, upright: "yes" }, ["upright: must be true or false"]],
    [
      { ...row, layout: "chain", upright: true },
      [
        "upright: is for a row; a chain lies flat, a ring turns its tiles as it goes, and a tile of a grid says its own",
      ],
    ],
    [{ ...row, color: "teal" }, [`color: must be a colour: ${colorNames.join(", ")}`]],
    [
      { ...row, tiles: [1, 2] },
      [
        "tiles[0]: must be the two halves of a tile, such as [3, 5]",
        "tiles[1]: must be the two halves of a tile, such as [3, 5]",
      ],
    ],
    [{ ...row, tiles: "1|2" }, ["tiles: must be a list"]],
    [{ ...row, tiles: [] }, ["tiles: must hold at least 1"]],
    [{ ...row, tiles: pairs(6) }, ["tiles: must hold at most 5"]],
    [{ ...row, upright: true, tiles: pairs(9) }, ["tiles: must hold at most 8"]],
    [{ ...row, layout: "chain", tiles: pairs(7) }, ["tiles: must hold at most 6"]],
    [{ ...row, layout: "ring", tiles: pairs(3) }, ["tiles: must hold at least 4"]],
    [{ ...row, layout: "ring", tiles: pairs(13) }, ["tiles: must hold at most 12"]],
    [
      {
        ...grid,
        tiles: Array.from({ length: 21 }, (_, i) => ({
          halves: [1, 2],
          at: [1 + Math.floor(i / 5), 1 + 2 * (i % 5)],
        })),
      },
      ["tiles: must hold at most 20"],
    ],
    [
      { ...row, tiles: [[1, 2, 3]] },
      ["tiles[0]: must be the two halves of a tile, such as [3, 5]"],
    ],
    [{ ...row, tiles: [[1, 10]] }, ["tiles[0][1]: must be from 0 to 9"]],
    [{ ...row, tiles: [[1, 2.5]] }, ["tiles[0][1]: must be a whole number"]],
    [
      { ...row, tiles: [[1, "x"]] },
      ['tiles[0][1]: must be a number of pips from 0 to 9, "?" or "cloud"'],
    ],
    [{ ...row, columns: 3 }, ["columns: is for a ring"]],
    [{ ...grid, columns: 3 }, ["columns: is for a ring"]],
    [{ ...row, layout: "ring", tiles: pairs(6), columns: 2 }, ["columns: must be from 3 to 5"]],
    [{ ...row, layout: "ring", tiles: pairs(6), columns: 6 }, ["columns: must be from 3 to 5"]],
    [{ ...grid, tiles: [[1, 2]] }, ["tiles[0]: must be a tile with halves, at and upright"]],
    [
      { ...grid, tiles: [{ halves: [1, 2], at: [1, 1], size: 2 }] },
      ["tiles[0].size: not a member of this kind"],
    ],
    [
      { ...grid, tiles: [{ halves: [1], at: [1, 1] }] },
      ["tiles[0].halves: must be the two halves of a tile, such as [3, 5]"],
    ],
    [
      { ...grid, tiles: [{ halves: [1, 2], at: [1, 1], upright: 1 }] },
      ["tiles[0].upright: must be true or false"],
    ],
    [
      { ...grid, tiles: [{ halves: [1, 2], at: 11 }] },
      ["tiles[0].at: must be [row, column] of its top or left half, counted from 1"],
    ],
    [
      { ...grid, tiles: [{ halves: [1, 2], at: [1, 10] }] },
      ["tiles[0].at[1]: must be from 1 to 9"],
    ],
    [
      { ...grid, tiles: [{ halves: [1, 2], at: [10, 1], upright: true }] },
      ["tiles[0].at[0]: must be from 1 to 9"],
    ],
    [
      { ...grid, tiles: [{ halves: [1, 2], at: [0, 1] }] },
      ["tiles[0].at[0]: must be from 1 to 10"],
    ],
    [
      {
        ...grid,
        tiles: [
          { halves: [1, 2], at: [1, 1] },
          { halves: [3, 4], at: [1, 2], upright: true },
        ],
      },
      ["tiles[1]: covers row 1, column 2, as tiles[0] does"],
    ],
  ];
  for (const [scene, want] of cases) assert.deepEqual(checked(scene), want, JSON.stringify(scene));
});

const examples = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../examples/scenes/domino.json"), "utf8"),
) as Obj[];

test("the words say every tile and half in order, and never what a cloud hides", () => {
  assert.equal(
    domino.describe(examples[1]!),
    "4 domino tiles lying flat end to end in a chain, from left to right. Tile 1: 2 dots on the left half and 4 dots on the right half. Tile 2: 4 dots on the left half and 1 dot on the right half. Tile 3: 1 dot on the left half and the right half hidden under a cloud. Tile 4: 3 dots on the left half and 5 dots on the right half.",
  );
  assert.equal(
    domino.describe(examples[4]!),
    "4 domino tiles laid end to end in a closed ring round the edge of a rectangle 3 halves across and 3 halves down, the middle empty; each tile's second half touches the next tile's first. Clockwise from the top-left corner, the tiles are: 3 and 4; 2 and 5; 2 and 3; 4 and cloud. The halves along each side, the corners shared: the top side, from left to right: 3, 4, 2; the right side, from top to bottom: 2, 5, 2; the bottom side, from right to left: 2, 3, 4; the left side, from bottom to top: 4, cloud, 3. A \"cloud\" half is hidden under a cloud.",
  );
  assert.match(
    domino.describe(examples[0]!),
    /Tile 5: a question mark on the top half and a question mark on the bottom half\.$/,
  );
  assert.match(domino.describe(examples[2]!), /The tiles are yellow\./);
  const board = domino.describe(examples[7]!);
  assert.match(board, /^8 domino tiles on a board 4 halves across and 4 halves down\./);
  assert.match(
    board,
    /Tile 3, upright in column 1, rows 2 and 3: 5 dots on the top half and 1 dot on the bottom half\./,
  );
  assert.match(
    board,
    /Row by row from the top, the halves read: row 1: 3, 1, 6, 0; row 2: 5, 0, 3, 2; row 3: 1, 2, cloud, 3; row 4: 2, 6, 1, 1\. A "cloud" half is hidden under a cloud; a 0 half is blank\.$/,
  );
  assert.equal(
    domino.describe({ kind: "domino", layout: "row", tiles: [["cloud", 0]] }),
    "1 domino tile in a row, apart, lying flat, from left to right. Tile 1: the left half hidden under a cloud and the right half blank.",
  );
});

test("every example passes, keeps to its width and draws the same bytes twice", () => {
  const grades = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/grades/domino.json"), "utf8"),
  ) as { grade: number; why: string }[];
  assert.ok(examples.length >= 11);
  assert.equal(grades.length, examples.length);
  for (const [i, scene] of examples.entries()) {
    const a = drawn(scene);
    assert.ok(a.width <= 640, `example ${i + 1}: ${a.width} wide`);
    assert.equal(a.svg, drawn(structuredClone(scene)).svg, `example ${i + 1}`);
    assert.ok(domino.describe(scene).length > 40, `example ${i + 1}`);
    const g = grades[i]!;
    assert.ok(Number.isInteger(g.grade) && g.grade >= 1 && g.grade <= 6, `example ${i + 1}`);
    assert.ok(g.why.split(" ").length <= 12, `example ${i + 1}: ${g.why}`);
  }
});

test("a cloud stays inside its half, clear of the line across the tile and of the tile's edge", () => {
  const scenes = [
    ...examples,
    {
      kind: "domino",
      layout: "row",
      tiles: [
        ["cloud", "cloud"],
        [1, "cloud"],
      ],
    },
    {
      kind: "domino",
      layout: "row",
      upright: true,
      tiles: [
        ["cloud", 2],
        ["cloud", "cloud"],
      ],
    },
  ] as Obj[];
  let clouds = 0;
  for (const [n, scene] of scenes.entries()) {
    const { svg } = drawn(scene);
    const tiles = tilesOf(svg);
    // The outlined puffs: drawn first, each with its stroke.
    const puffs = [
      ...svg.matchAll(
        /<circle (?:class="cloud" )?cx="([\d.-]+)" cy="([\d.-]+)" r="([\d.]+)" fill="#eef1f6" stroke="[^"]+" stroke-width="([\d.]+)"/g,
      ),
    ].map((m) => ({
      cx: Number(m[1]),
      cy: Number(m[2]),
      r: Number(m[3]) + Number(m[4]) / 2,
    }));
    for (const p of puffs) {
      const tile = tiles.find(
        (t) => p.cx > t.x && p.cx < t.x + t.width && p.cy > t.y && p.cy < t.y + t.height,
      );
      assert.ok(tile, `scene ${n + 1}: a cloud lies on a tile`);
      const upright = tile.height > tile.width;
      // The half the puff's cloud covers: the tile split across its length.
      const along = (upright ? tile.height : tile.width) / 2;
      const second = upright ? p.cy > tile.y + along : p.cx > tile.x + along;
      const x0 = tile.x + (!upright && second ? along : 0);
      const y0 = tile.y + (upright && second ? along : 0);
      const box = {
        x0,
        y0,
        x1: upright ? tile.x + tile.width : x0 + along,
        y1: upright ? y0 + along : tile.y + tile.height,
      };
      const room = 1 + 1.25; // half the line across, half the tile's outline
      assert.ok(p.cx - p.r >= box.x0 + room - 1e-6, `scene ${n + 1}: left`);
      assert.ok(p.cx + p.r <= box.x1 - room + 1e-6, `scene ${n + 1}: right`);
      assert.ok(p.cy - p.r >= box.y0 + room - 1e-6, `scene ${n + 1}: top`);
      assert.ok(p.cy + p.r <= box.y1 - room + 1e-6, `scene ${n + 1}: bottom`);
      clouds++;
    }
  }
  assert.ok(clouds > 20);
});

test("the words of dominoes in Russian say every tile's halves, in a row, a chain, a ring and a grid", () => {
  const ru = new Tongue("ru");
  const [row, chain, , grid, ring] = examples;
  assert.equal(
    domino.describe(row!, ru),
    "5 костяшек домино в ряд, порознь, вертикально, слева направо. Костяшка 1: на верхней половине 1 точка и на нижней половине 2 точки. Костяшка 2: на верхней половине 2 точки и на нижней половине 3 точки. Костяшка 3: на верхней половине 3 точки и на нижней половине 4 точки. Костяшка 4: на верхней половине 4 точки и на нижней половине 5 точек. Костяшка 5: на верхней половине знак вопроса и на нижней половине знак вопроса.",
  );
  assert.equal(
    domino.describe(chain!, ru),
    "4 костяшки домино цепочкой, конец к концу, горизонтально, слева направо. Костяшка 1: на левой половине 2 точки и на правой половине 4 точки. Костяшка 2: на левой половине 4 точки и на правой половине 1 точка. Костяшка 3: на левой половине 1 точка и правая половина под облаком. Костяшка 4: на левой половине 3 точки и на правой половине 5 точек.",
  );
  assert.equal(
    domino.describe(grid!, ru),
    "4 костяшки домино на поле: 4 половины в ширину и 2 в высоту. Костяшка 1, горизонтально в ряду 1, столбцы 1 и 2: на левой половине 3 точки и на правой половине 5 точек. Костяшка 2, горизонтально в ряду 1, столбцы 3 и 4: на левой половине 1 точка и на правой половине 3 точки. Костяшка 3, горизонтально в ряду 2, столбцы 1 и 2: на левой половине 4 точки и правая половина под облаком. Костяшка 4, горизонтально в ряду 2, столбцы 3 и 4: на левой половине 2 точки и на правой половине 2 точки. По рядам сверху вниз половины такие: ряд 1: 3, 5, 1, 3; ряд 2: 4, облако, 2, 2. Половина «облако» спрятана под облаком.",
  );
  assert.equal(
    domino.describe(ring!, ru),
    "4 костяшки домино кольцом, конец к концу, по краю прямоугольника: 3 половины в ширину и 3 в высоту, середина пустая; вторая половина каждой костяшки касается первой половины следующей. По часовой стрелке от левого верхнего угла костяшки такие: 3 и 4; 2 и 5; 2 и 3; 4 и облако. Половины вдоль каждой стороны, углы общие: верхняя сторона, слева направо: 3, 4, 2; правая сторона, сверху вниз: 2, 5, 2; нижняя сторона, справа налево: 2, 3, 4; левая сторона, снизу вверх: 4, облако, 3. Половина «облако» спрятана под облаком.",
  );
  assert.equal(
    domino.describe({ kind: "domino", layout: "row", tiles: [[1, 2]], color: "red" }, ru),
    "1 костяшка домино в ряд, порознь, горизонтально, слева направо. Костяшка красная. Костяшка 1: на левой половине 1 точка и на правой половине 2 точки.",
  );
  assert.match(
    domino.describe(examples[7]!, ru),
    /правая половина пустая\..* Половина «облако» спрятана под облаком; половина 0 пустая\.$/,
  );
  assert.match(domino.describe(examples[2]!, ru), / Костяшки жёлтые\. /);
});

test("every example of dominoes has its words in Russian, in the picture and in its text", () => {
  for (const [i, scene] of examples.entries()) {
    const ru = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
  }
});

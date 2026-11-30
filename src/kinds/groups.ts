import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colors, faint, ink, outline, soft } from "../style.ts";
import { type P, poly } from "../svg.ts";
import { checkThing, count, drawThing, type Thing } from "../things.ts";
import { article, capital, listOf } from "../words.ts";

/**
 * Groups: things in groups, each group in a holder the picture draws itself —
 * a tree, a bush, a plate, a basket, a box, a pond, a jar — or in none. The
 * holder has places, and the picture puts each thing in a place of its own,
 * so a group shows exactly as many things as the scene says. A group with no
 * holder or in a box may stand in rows: an array of equal rows, as "3 rows of 4".
 */
export const holders = ["none", "tree", "bush", "plate", "basket", "box", "pond", "jar"] as const;
export type Holder = (typeof holders)[number];
export type Group = {
  holder?: Holder;
  items: { thing: Thing; count: number }[];
  label?: string;
  rows?: number;
};
export type GroupsScene = { kind: "groups"; groups: Group[] };

const most = 24;
/** The holders whose things may stand in rows, and the most things a row holds. */
const rowHolders: readonly Holder[] = ["none", "box"];
const mostInRow = 8;

/** rowsIn lays k places out in rows that fit a shape, given each row's width. */
function rowsIn(k: number, height: number, widthAt: (y: number) => number, size: number): P[] {
  for (let s = size; s >= 14; s -= 2) {
    const rows = Math.floor(height / s);
    const capacity: { y: number; fits: number }[] = [];
    for (let r = 0; r < rows; r++) {
      const y = (r + 0.5) * s + (height - rows * s) / 2;
      capacity.push({ y, fits: Math.floor(widthAt(y) / s) });
    }
    const total = capacity.reduce((sum, c) => sum + c.fits, 0);
    if (total < k) continue;
    // Use the fewest rows, taken from the middle out, that hold k.
    const order = capacity
      .map((_, i) => i)
      .sort((a, b) => Math.abs(a - (rows - 1) / 2) - Math.abs(b - (rows - 1) / 2));
    const used = new Set<number>();
    let room = 0;
    for (const i of order) {
      if (room >= k) break;
      used.add(i);
      room += capacity[i]!.fits;
    }
    const chosen = [...used].sort((a, b) => a - b);
    const per = chosen.map((i) => capacity[i]!.fits);
    // Spread k over the chosen rows as evenly as their room allows.
    const counts = per.map(() => 0);
    for (let left = k, i = 0; left > 0; i = (i + 1) % counts.length) {
      if (counts[i]! < per[i]!) {
        counts[i]!++;
        left--;
      }
    }
    const out: P[] = [];
    chosen.forEach((rowIndex, j) => {
      const y = capacity[rowIndex]!.y;
      const c = counts[j]!;
      for (let i = 0; i < c; i++) out.push({ x: (i - (c - 1) / 2) * s, y });
    });
    return out.map((p) => ({ ...p, s }) as P & { s: number });
  }
  throw new Error(`no room for ${k} things`);
}

function expand(group: Group): Thing[] {
  return group.items.flatMap((item) => Array.from({ length: item.count }, () => item.thing));
}

type Box = { width: number; height: number };

/** The side of a cell of a box whose things stand in rows, and the width of the box's walls. */
const cell = 42;
const wall = 12;

/**
 * drawTray draws a box whose things stand in rows as a box seen from above, a cell for each
 * thing inside its walls, as sweets lie in a box of sweets: the rows from the top, each from the
 * left.
 */
function drawTray(pen: Pen, things: readonly Thing[], rows: number): Box {
  const cols = things.length / rows;
  const x = 4;
  const y = 4;
  const w = cols * cell + 2 * wall;
  const h = rows * cell + 2 * wall;
  const color = colors.brown;
  pen.el("rect", {
    x,
    y,
    width: w,
    height: h,
    rx: 8,
    fill: color.fill,
    stroke: ink,
    "stroke-width": outline,
  });
  pen.el("rect", {
    x: x + wall,
    y: y + wall,
    width: cols * cell,
    height: rows * cell,
    fill: soft,
    stroke: color.dark,
    "stroke-width": 2,
  });
  let lines = "";
  for (let c = 1; c < cols; c++) lines += `M${x + wall + c * cell} ${y + wall}v${rows * cell}`;
  for (let r = 1; r < rows; r++) lines += `M${x + wall} ${y + wall + r * cell}h${cols * cell}`;
  if (lines) pen.el("path", { d: lines, stroke: faint, "stroke-width": 1.5, fill: "none" });
  things.forEach((t, i) => {
    const cx = x + wall + ((i % cols) + 0.5) * cell;
    const cy = y + wall + (Math.floor(i / cols) + 0.5) * cell;
    drawThing(pen, t, cx, cy, cell - 8);
  });
  return { width: w + 8, height: h + 8 };
}

/** drawGroup draws one holder with its things, its top left at 0, 0. */
export function drawGroup(pen: Pen, group: Group, fit: number): Box {
  const things = expand(group);
  const k = things.length;
  const room = Math.max(k, fit);
  const holder = group.holder ?? "none";
  const put = (places: P[], dx: number, dy: number) => {
    const s = (places[0] as P & { s?: number })?.s ?? 30;
    places.forEach((p, i) => {
      drawThing(pen, things[i]!, dx + p.x, dy + p.y, s - 3);
    });
  };
  switch (holder) {
    case "tree":
    case "bush": {
      const R = Math.max(62, Math.sqrt(room) * 24);
      const cx = R + 14;
      const cy = R + 6;
      const leaf = colors.green;
      const lobes = [
        { x: cx - R * 0.55, y: cy + R * 0.25, r: R * 0.62 },
        { x: cx + R * 0.55, y: cy + R * 0.25, r: R * 0.62 },
        { x: cx, y: cy - R * 0.35, r: R * 0.7 },
      ];
      if (holder === "tree") {
        pen.el("path", {
          d: poly([
            { x: cx - 13, y: cy + R * 0.6 },
            { x: cx + 13, y: cy + R * 0.6 },
            { x: cx + 17, y: cy + R + 46 },
            { x: cx - 17, y: cy + R + 46 },
          ]),
          fill: colors.brown.fill,
          stroke: ink,
          "stroke-width": outline,
          "stroke-linejoin": "round",
        });
      }
      for (const l of lobes)
        pen.el("circle", {
          cx: l.x,
          cy: l.y,
          r: l.r,
          fill: leaf.fill,
          stroke: ink,
          "stroke-width": outline,
        });
      pen.el("circle", { cx, cy, r: R * 0.98, fill: leaf.fill });
      for (const l of lobes)
        pen.el("circle", { cx: l.x, cy: l.y, r: l.r - outline / 2, fill: leaf.fill });
      const places = rowsIn(
        k,
        R * 1.7,
        (y) => 2 * Math.sqrt(Math.max(0, (R * 0.92) ** 2 - (y - R * 0.85) ** 2)),
        40,
      );
      put(places, cx, cy - R * 0.85);
      const height = holder === "tree" ? cy + R + 48 : cy + R * 0.95;
      return { width: 2 * R + 28, height };
    }
    case "plate":
    case "pond": {
      const w = Math.max(150, Math.ceil(Math.sqrt(room * 2.2)) * 38 + 40);
      const h = w * 0.55;
      const cx = w / 2 + 6;
      const cy = h / 2 + 6;
      if (holder === "plate") {
        pen.el("ellipse", {
          cx,
          cy,
          rx: w / 2,
          ry: h / 2,
          fill: "#ffffff",
          stroke: ink,
          "stroke-width": outline,
        });
        pen.el("ellipse", {
          cx,
          cy,
          rx: w / 2 - 12,
          ry: h / 2 - 9,
          fill: "none",
          stroke: colors.blue.fill,
          "stroke-width": 3,
        });
      } else {
        pen.el("ellipse", {
          cx,
          cy,
          rx: w / 2,
          ry: h / 2,
          fill: "#9fd3f4",
          stroke: ink,
          "stroke-width": outline,
        });
        pen.el("path", {
          d: `M${cx - w * 0.3} ${cy - h * 0.1}q14 -8 28 0q14 8 28 0`,
          fill: "none",
          stroke: "#ffffff",
          "stroke-width": 2.5,
        });
      }
      const places = rowsIn(
        k,
        h * 0.8,
        (y) => 2 * (w / 2 - 16) * Math.sqrt(Math.max(0, 1 - ((y - h * 0.4) / (h * 0.45)) ** 2)),
        38,
      );
      put(places, cx, cy - h * 0.4);
      return { width: w + 12, height: h + 12 };
    }
    case "basket":
    case "box":
    case "jar": {
      if (group.rows) return drawTray(pen, things, group.rows);
      const s = 36;
      const cols = Math.min(5, Math.max(2, Math.ceil(Math.sqrt(room * 1.4))));
      const fitRows = Math.ceil(room / cols);
      const w = cols * s + 30;
      const cx = w / 2 + 17;
      const place = (i: number, base: number): P => {
        const row = Math.floor(i / cols);
        const inRow = Math.min(cols, k - row * cols);
        return { x: cx + ((i % cols) - (inRow - 1) / 2) * s, y: base - s / 2 - row * (s - 2) };
      };
      if (holder === "jar") {
        const top = 20;
        const bottom = top + fitRows * (s - 2) + 22;
        pen.el("rect", {
          x: cx - w / 2,
          y: top,
          width: w,
          height: bottom - top,
          rx: 18,
          fill: "#e7f4fd",
          stroke: ink,
          "stroke-width": outline,
        });
        things.forEach((t, i) => {
          const p = place(i, bottom - 8);
          drawThing(pen, t, p.x, p.y, s - 4);
        });
        pen.el("rect", {
          x: cx - w / 2 + 8,
          y: top - 12,
          width: w - 16,
          height: 16,
          rx: 5,
          fill: colors.red.fill,
          stroke: ink,
          "stroke-width": outline,
        });
        return { width: w + 34, height: bottom + 4 };
      }
      // The things stand in rows on the rim, each whole in sight; the front
      // of the holder covers no more than the lowest few pixels of the first row.
      const heap = fitRows * (s - 2);
      const rim = 22 + heap + (holder === "basket" ? 24 : 6);
      const bottom = rim + 52;
      const color = holder === "basket" ? colors.orange : colors.brown;
      if (holder === "basket") {
        const arc = `M${cx - w * 0.4} ${rim}C${cx - w * 0.4} ${rim - heap - 70} ${cx + w * 0.4} ${rim - heap - 70} ${cx + w * 0.4} ${rim}`;
        pen.el("path", { d: arc, fill: "none", stroke: ink, "stroke-width": 7 });
        pen.el("path", { d: arc, fill: "none", stroke: color.fill, "stroke-width": 3.5 });
      } else {
        pen.el("path", {
          d: poly([
            { x: cx - w / 2, y: rim },
            { x: cx - w / 2 - 14, y: rim - 18 },
            { x: cx + w / 2 + 14, y: rim - 18 },
            { x: cx + w / 2, y: rim },
          ]),
          fill: color.dark,
          stroke: ink,
          "stroke-width": outline,
          "stroke-linejoin": "round",
        });
      }
      things.forEach((t, i) => {
        const p = place(i, rim + 6);
        drawThing(pen, t, p.x, p.y, s - 4);
      });
      pen.el("path", {
        d: poly([
          { x: cx - w / 2, y: rim },
          { x: cx + w / 2, y: rim },
          { x: cx + w / 2 - (holder === "basket" ? 12 : 0), y: bottom },
          { x: cx - w / 2 + (holder === "basket" ? 12 : 0), y: bottom },
        ]),
        fill: color.fill,
        stroke: ink,
        "stroke-width": outline,
        "stroke-linejoin": "round",
      });
      if (holder === "basket") {
        for (let y = rim + 12; y < bottom - 4; y += 12)
          pen.el("path", {
            d: `M${cx - w / 2 + 8} ${y}H${cx + w / 2 - 8}`,
            stroke: color.dark,
            "stroke-width": 2,
          });
      }
      return { width: w + 34, height: bottom + 4 };
    }
    case "none": {
      const s = 44;
      const cols = group.rows
        ? k / group.rows
        : Math.min(6, Math.max(1, Math.ceil(Math.sqrt(k * 1.6))));
      const rows = Math.ceil(k / cols);
      things.forEach((t, i) => {
        const row = Math.floor(i / cols);
        const inRow = Math.min(cols, k - row * cols);
        drawThing(
          pen,
          t,
          (cols * s) / 2 + 4 + ((i % cols) - (inRow - 1) / 2) * s,
          row * s + s / 2 + 4,
          s - 4,
        );
      });
      return { width: cols * s + 8, height: rows * s + 8 };
    }
  }
}

/** The room between two holders, and the widest a line of holders goes. */
const between = 18;
const widest = 640 - 2 * margin;
const leastScale = 0.8;

/** fitOf is how many things each holder of a kind makes room for: as many as the fullest has. */
function fitOf(list_: readonly Group[], g: Group): number {
  const holder = g.holder ?? "none";
  return Math.max(
    ...list_.filter((o) => (o.holder ?? "none") === holder).map((o) => expand(o).length),
  );
}

/**
 * linesOf splits the holders, by their widths, into the fewest lines that keep within the
 * picture's width, as even as can be — the upper lines hold one more than the lower when the
 * count does not divide —, the holders drawn smaller, down to a least scale, rather than on one
 * more line.
 */
function linesOf(widths: readonly number[]): { lines: number[][]; scale: number } {
  const k = widths.length;
  for (let count = 1; ; count++) {
    const lines: number[][] = [];
    for (let l = 0, at = 0; l < count; l++) {
      const take = Math.floor(k / count) + (l < k % count ? 1 : 0);
      lines.push(Array.from({ length: take }, (_, j) => at + j));
      at += take;
    }
    const scale = Math.min(
      1,
      ...lines.map(
        (line) =>
          (widest - between * (line.length - 1)) / line.reduce((sum, i) => sum + widths[i]!, 0),
      ),
    );
    if (scale >= leastScale || count === k) return { lines, scale: Math.min(1, scale) };
  }
}

export const groups: Kind = {
  kind: "groups",
  members: ["kind", "groups"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    list(scene.groups, "groups", problems, 1, 6).forEach((g, i) => {
      const path = `groups[${i}]`;
      if (!isObj(g)) {
        problems.push(`${path}: must be a group`);
        return;
      }
      only(g, ["holder", "items", "label", "rows"], path, problems);
      if (g.holder !== undefined) oneOf(g.holder, holders, `${path}.holder`, problems);
      let total = 0;
      list(g.items, `${path}.items`, problems, 1, 4).forEach((item, j) => {
        if (!isObj(item)) {
          problems.push(`${path}.items[${j}]: must be a thing and a count`);
          return;
        }
        only(item, ["thing", "count"], `${path}.items[${j}]`, problems);
        checkThing(item.thing, `${path}.items[${j}].thing`, problems);
        total += int(item.count, `${path}.items[${j}].count`, problems, 1, most);
      });
      if (total > most) problems.push(`${path}.items: at most ${most} things in a group`);
      if (g.label !== undefined) text(g.label, `${path}.label`, problems, 10);
      if (g.rows !== undefined) {
        const before = problems.length;
        const rows = int(g.rows, `${path}.rows`, problems, 1, 6);
        const holder = g.holder ?? "none";
        if (holders.includes(holder as Holder) && !rowHolders.includes(holder as Holder))
          problems.push(
            `${path}.rows: things stand in rows with no holder or in a box, not in ${article(String(holder))}`,
          );
        if (problems.length === before && total > 0) {
          if (total % rows !== 0)
            problems.push(`${path}.rows: ${total} things do not make ${rows} equal rows`);
          else if (total / rows > mostInRow)
            problems.push(`${path}.rows: at most ${mostInRow} things in a row; use more rows`);
        }
      }
    });
  },
  draw(scene: Obj, pen: Pen) {
    const list_ = (scene as unknown as GroupsScene).groups;
    const drawn = list_.map((g) => {
      const sub = pen.sub();
      return { sub, label: g.label, ...drawGroup(sub, g, fitOf(list_, g)) };
    });
    const { lines, scale } = linesOf(drawn.map((d) => d.width));
    const labelled = drawn.some((d) => d.label);
    const lineW = lines.map(
      (line) =>
        line.reduce((sum, i) => sum + drawn[i]!.width * scale, 0) + between * (line.length - 1),
    );
    const width = Math.max(...lineW);
    let y = margin;
    lines.forEach((line, l) => {
      const height = Math.max(...line.map((i) => drawn[i]!.height * scale));
      let x = margin + (width - lineW[l]!) / 2;
      for (const i of line) {
        const d = drawn[i]!;
        pen.place(d.sub, x, y + height - d.height * scale, scale);
        if (d.label) pen.text(x + (d.width * scale) / 2, y + height + 18, d.label, { size: 18 });
        x += d.width * scale + between;
      }
      y += height + (labelled ? 34 : 0) + between;
    });
    return { width: width + 2 * margin, height: y - between + margin };
  },
  describe(scene: Obj) {
    const list_ = (scene as unknown as GroupsScene).groups;
    const one = (g: Group, alone: boolean) => {
      const things = listOf(g.items.map((item) => count(item.thing, item.count)));
      const k = g.items.reduce((sum, item) => sum + item.count, 0);
      const what = g.rows
        ? `${things}, in ${g.rows === 1 ? "a row" : `${g.rows} rows`} of ${k / g.rows}${g.items.length > 1 ? ", in that order row by row from the top, each row from the left" : ""}`
        : things;
      const holder = g.holder && g.holder !== "none" ? g.holder : "group";
      if (alone)
        return `${g.label ? `${capital(holder)} ${g.label}` : capital(article(holder))}: ${what}.`;
      return `${g.label ? `${holder} ${g.label}` : article(holder)} with ${what}`;
    };
    if (list_.length === 1) return one(list_[0]!, true);
    const { lines } = linesOf(list_.map((g) => drawGroup(new Pen(), g, fitOf(list_, g)).width));
    const say = (line: number[]) => line.map((i) => one(list_[i]!, false)).join("; ");
    if (lines.length === 1) return `${list_.length} groups, from left to right: ${say(lines[0]!)}.`;
    return [
      `${list_.length} groups in ${lines.length} lines, one under another.`,
      ...lines.map((line, l) => `Line ${l + 1} from the top, from left to right: ${say(line)}.`),
    ].join(" ");
  },
};

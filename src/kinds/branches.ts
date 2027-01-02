import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colorsRu, counted, listRu, noun, ordinalRu } from "../ru.ts";
import {
  type ColorName,
  colorNames,
  colors,
  ground,
  ink,
  isColor,
  outline,
  textOn,
} from "../style.ts";
import { n, type P } from "../svg.ts";
import { checkThing, drawThing, nounOf, sameThing, type Thing, wordOf } from "../things.ts";
import { smallText } from "./commands-parts.ts";

/**
 * Branches: a tree — a decision tree, a family tree, a sorting tree or a
 * knockout bracket. Each node is a box with a label, a thing (with a label
 * under it or not), or "?" where the question asks; a line joins it to each
 * of its children, and a label may stand on that line, such as "yes" and
 * "no". The tree grows from its root down, up, right or left; its lines are
 * straight, or elbows as in a bracket. In a bracket every node that is not a
 * player is the winner of the match between its two children, so it shows
 * one of them, or "?".
 */
export type TreeNode = {
  label?: string;
  thing?: Thing;
  color?: ColorName;
  ask?: true;
  branch?: string;
  children?: TreeNode[];
};
export const grows = ["down", "up", "right", "left"] as const;
export type Grow = (typeof grows)[number];
export const lineStyles = ["straight", "elbow"] as const;
export type LineStyle = (typeof lineStyles)[number];
export type BranchesScene = {
  kind: "branches";
  root: TreeNode;
  grow?: Grow;
  lines?: LineStyle;
  bracket?: boolean;
};

const mostNodes = 31;
const mostLevels = 6;
const mostChildren = 5;
const wide = 616;
const tall = 600;
/** Two looks: the usual one, and a tighter one for a tree that does not fit it; under is the size of a label under a thing. */
const looks = [
  { thing: 44, font: 16, under: 15, sibling: 12 },
  { thing: 34, font: 14, under: 14, sibling: 8 },
] as const;
type Look = (typeof looks)[number];
const pillFont = 14;
const pillH = 22;

type Box = { x: number; y: number; w: number; h: number };
type Placed = {
  node: TreeNode;
  path: string;
  depth: number;
  parent?: Placed;
  children: Placed[];
  box: Box;
  /** where the lines to its children leave it, and where the line from its parent comes in. */
  out: P;
  in: P;
  pill?: Box;
  /** the corners of the line from its parent, from the parent to it. */
  line: P[];
};

function nodeSize(node: TreeNode, look: Look): { w: number; h: number } {
  if (node.ask) return { w: look.thing, h: look.thing };
  if (node.thing !== undefined && node.label !== undefined)
    return {
      w: Math.max(look.thing + 2, textWidth(node.label, look.under) + 8),
      h: look.thing + look.font + 6,
    };
  if (node.thing !== undefined) return { w: look.thing + 2, h: look.thing + 2 };
  return {
    w: Math.max(look.thing, textWidth(node.label ?? "", look.font) + 20),
    h: look.font * 2 + 2,
  };
}

function pillSize(label: string): { w: number; h: number } {
  return { w: Math.max(26, textWidth(label, pillFont) + 12), h: pillH };
}

type Tree = { placed: Placed[]; width: number; height: number };

/** layout places every node: levels along the way the tree grows, each subtree in a band of its own across it. */
function layout(s: BranchesScene, look: Look): Tree {
  const grow = s.grow ?? "down";
  const across = grow === "right" || grow === "left";
  const elbow = (s.lines ?? (s.bracket ? "elbow" : "straight")) === "elbow";
  const placed: Placed[] = [];
  const build = (node: TreeNode, path: string, depth: number, parent?: Placed): Placed => {
    const size = nodeSize(node, look);
    const p: Placed = {
      node,
      path,
      depth,
      children: [],
      box: { x: 0, y: 0, w: size.w, h: size.h },
      out: { x: 0, y: 0 },
      in: { x: 0, y: 0 },
      line: [],
      ...(parent ? { parent } : {}),
    };
    placed.push(p);
    p.children = (node.children ?? []).map((c, i) =>
      build(c, `${path}.children[${i}]`, depth + 1, p),
    );
    return p;
  };
  const root = build(s.root, "root", 0);
  const main = (p: Placed) => (across ? p.box.w : p.box.h);
  const cross = (p: Placed) => (across ? p.box.h : p.box.w);
  /** room is the breadth a node keeps for itself: its own, or more for the label on its line, which stands partway along a straight line and on the last leg of an elbow. */
  const room = (p: Placed) => {
    if (p.node.branch === undefined) return cross(p);
    const size = pillSize(p.node.branch);
    const pill = across ? size.h : size.w;
    return Math.max(cross(p), elbow ? pill + 6 : 2 * pill + 6);
  };
  const levels = Math.max(...placed.map((p) => p.depth)) + 1;
  const levelMain = Array.from({ length: levels }, (_, d) =>
    Math.max(...placed.filter((p) => p.depth === d).map(main)),
  );
  const gapAfter = Array.from({ length: levels - 1 }, (_, d) => {
    const pills = placed
      .filter((p) => p.depth === d + 1 && p.node.branch !== undefined)
      .map((p) => pillSize(p.node.branch ?? ""));
    if (pills.length === 0) return across ? 46 : 40;
    return across ? Math.max(...pills.map((q) => q.w)) + 34 : pillH + 40;
  });
  const levelAt: number[] = [];
  let at = 0;
  for (let d = 0; d < levels; d++) {
    levelAt.push(at);
    at += levelMain[d]! + (gapAfter[d] ?? 0);
  }
  const length = at;
  const extent = new Map<Placed, number>();
  const measure = (p: Placed): number => {
    const kids = p.children.map(measure);
    const sum = kids.reduce((a, b) => a + b, 0) + look.sibling * Math.max(0, kids.length - 1);
    const e = Math.max(room(p), sum);
    extent.set(p, e);
    return e;
  };
  const breadth = measure(root);
  const centre = new Map<Placed, number>();
  const place = (p: Placed, from: number) => {
    const e = extent.get(p)!;
    const kids = p.children;
    const sum =
      kids.reduce((a, k) => a + extent.get(k)!, 0) + look.sibling * Math.max(0, kids.length - 1);
    let x = from + (e - sum) / 2;
    for (const k of kids) {
      place(k, x);
      x += extent.get(k)! + look.sibling;
    }
    const half = cross(p) / 2;
    const c =
      kids.length > 0
        ? (centre.get(kids[0]!)! + centre.get(kids[kids.length - 1]!)!) / 2
        : from + e / 2;
    centre.set(p, Math.min(from + e - half, Math.max(from + half, c)));
  };
  place(root, 0);
  // From (main, cross) to the picture's x, y, margins included.
  const width = across ? length : breadth;
  const height = across ? breadth : length;
  const to = (m: number, c: number): P => {
    if (grow === "down") return { x: margin + c, y: margin + m };
    if (grow === "up") return { x: margin + c, y: margin + length - m };
    if (grow === "right") return { x: margin + m, y: margin + c };
    return { x: margin + length - m, y: margin + c };
  };
  for (const p of placed) {
    const mid = levelAt[p.depth]! + levelMain[p.depth]! / 2;
    const c = to(mid, centre.get(p)!);
    p.box.x = c.x - p.box.w / 2;
    p.box.y = c.y - p.box.h / 2;
    const half = main(p) / 2;
    p.out = to(mid + half, centre.get(p)!);
    p.in = to(mid - half, centre.get(p)!);
  }
  for (const p of placed) {
    const parent = p.parent;
    if (!parent) continue;
    if (elbow) {
      const bar = levelAt[parent.depth]! + levelMain[parent.depth]! + gapAfter[parent.depth]! / 2;
      const a = to(bar, centre.get(parent)!);
      const b = to(bar, centre.get(p)!);
      p.line = [parent.out, a, b, p.in];
    } else p.line = [parent.out, p.in];
    if (p.node.branch !== undefined) {
      const size = pillSize(p.node.branch);
      // On a straight line the label stands a little nearer the child, whose branch it names.
      const [u, v] = elbow ? [p.line[2]!, p.line[3]!] : [p.line[0]!, p.line[1]!];
      const t = elbow ? 0.5 : 0.58;
      const mx = u.x + (v.x - u.x) * t;
      const my = u.y + (v.y - u.y) * t;
      p.pill = { x: mx - size.w / 2, y: my - size.h / 2, w: size.w, h: size.h };
    }
  }
  return { placed, width: width + 2 * margin, height: height + 2 * margin };
}

function overlaps(a: Box, b: Box, room = 0): boolean {
  return (
    a.x < b.x + b.w + room &&
    b.x < a.x + a.w + room &&
    a.y < b.y + b.h + room &&
    b.y < a.y + a.h + room
  );
}

/** crosses tells whether a line through the points runs through a box. */
function crosses(points: readonly P[], box: Box): boolean {
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    for (let t = 0; t <= 1; t += 1 / 40) {
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      if (x > box.x + 1 && x < box.x + box.w - 1 && y > box.y + 1 && y < box.y + box.h - 1)
        return true;
    }
  }
  return false;
}

/** thingSize is the size a node's thing is drawn at in a look. */
function thingSize(look: Look): number {
  return look.thing - 2;
}

/** troubles lists what a tree drawn in a look would get wrong: too big, text too small, or labels on lines that cover something. */
function troubles(s: BranchesScene, tree: Tree, look: Look): string[] {
  const out: string[] = [];
  for (const p of tree.placed) {
    if (p.node.thing === undefined || p.node.ask) continue;
    const small = smallText(p.node.thing, thingSize(look), `${p.path}.thing`);
    if (small) out.push(`${small}; write it as the node's label instead`);
  }
  const w = tree.width - 2 * margin;
  const h = tree.height - 2 * margin;
  if (w > wide)
    out.push(
      `root: the tree is ${Math.round(w)} px wide, more than ${wide}; use fewer nodes across, shorter labels${
        s.grow === "right" || s.grow === "left" ? "" : ', or "grow": "right"'
      }`,
    );
  if (h > tall)
    out.push(
      `root: the tree is ${Math.round(h)} px tall, more than ${tall}; use fewer levels or fewer nodes${
        s.grow === "right" || s.grow === "left" ? ' across, or "grow": "down"' : ""
      }`,
    );
  const pills = tree.placed.filter((p) => p.pill);
  for (const p of pills) {
    const box = p.pill!;
    const covered =
      pills.some(
        (q) =>
          q !== p && tree.placed.indexOf(q) < tree.placed.indexOf(p) && overlaps(q.pill!, box, 2),
      ) ||
      tree.placed.some((q) => overlaps(q.box, box, 2)) ||
      tree.placed.some((q) => q !== p && q.line.length > 0 && crosses(q.line, box));
    if (covered)
      out.push(
        `${p.path}.branch: the label "${p.node.branch}" would cover another label, line or node; shorten it, or the labels beside it`,
      );
  }
  return out;
}

function pickLook(s: BranchesScene): { tree: Tree; look: Look; problems: string[] } {
  let last: { tree: Tree; look: Look; problems: string[] } | undefined;
  for (const look of looks) {
    const tree = layout(s, look);
    const problems = troubles(s, tree, look);
    last = { tree, look, problems };
    if (problems.length === 0) break;
  }
  return last!;
}

function checkNode(
  value: unknown,
  path: string,
  depth: number,
  bracket: boolean,
  problems: Problems,
  counter: { nodes: number },
): void {
  if (!isObj(value)) {
    problems.push(`${path}: must be a node: an object with a label, a thing or ask`);
    return;
  }
  counter.nodes++;
  only(value, ["label", "thing", "color", "ask", "branch", "children"], path, problems);
  if (value.ask !== undefined) {
    if (value.ask !== true) problems.push(`${path}.ask: must be true`);
    else if (value.label !== undefined || value.thing !== undefined || value.color !== undefined)
      problems.push(`${path}: a node that asks shows "?" alone, with no label, thing or color`);
  } else if (value.label === undefined && value.thing === undefined)
    problems.push(`${path}: needs a label, a thing or "ask": true`);
  if (value.label !== undefined) {
    const label = text(value.label, `${path}.label`, problems, 16);
    if (label === "?")
      problems.push(`${path}.label: write "ask": true for the node the question asks`);
  }
  if (value.thing !== undefined) {
    if (isObj(value.thing) && (value.thing.ask === true || value.thing.empty === true))
      problems.push(`${path}.thing: write "ask": true on the node for "?"; a node is never empty`);
    else checkThing(value.thing, `${path}.thing`, problems);
  }
  if (value.color !== undefined) {
    if (!isColor(value.color))
      problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
    else if (value.thing !== undefined || value.label === undefined)
      problems.push(`${path}.color: only a box with a label and no thing has a colour`);
  }
  if (value.branch !== undefined) {
    if (depth === 0) problems.push("root.branch: the root has no line above it to label");
    else text(value.branch, `${path}.branch`, problems, 8);
  }
  if (value.children === undefined) return;
  if (depth + 1 >= mostLevels) {
    problems.push(`${path}.children: at most ${mostLevels} levels, the root's included`);
    return;
  }
  const kids = list(value.children, `${path}.children`, problems, 1, mostChildren);
  if (bracket && kids.length !== 2)
    problems.push(`${path}.children: a match in a bracket has two players, not ${kids.length}`);
  kids.forEach((k, i) => {
    checkNode(k, `${path}.children[${i}]`, depth + 1, bracket, problems, counter);
  });
}

function nodesOf(root: TreeNode): { node: TreeNode; path: string; depth: number }[] {
  const out: { node: TreeNode; path: string; depth: number }[] = [];
  const queue = [{ node: root, path: "root", depth: 0 }];
  while (queue.length > 0) {
    const next = queue.shift()!;
    out.push(next);
    (next.node.children ?? []).forEach((c, i) => {
      queue.push({ node: c, path: `${next.path}.children[${i}]`, depth: next.depth + 1 });
    });
  }
  return out;
}

function same(a: TreeNode, b: TreeNode): boolean {
  return (
    a.label === b.label &&
    ((a.thing === undefined && b.thing === undefined) ||
      (a.thing !== undefined && b.thing !== undefined && sameThing(a.thing, b.thing)))
  );
}

function leavesOf(node: TreeNode): TreeNode[] {
  return node.children ? node.children.flatMap(leavesOf) : [node];
}

/** name says a node: its label in quotes, its thing, both, or "?". */
function name(node: TreeNode): string {
  if (node.ask) return "?";
  const thing = node.thing === undefined ? undefined : wordOf(node.thing);
  if (node.label !== undefined)
    return `"${node.label}"${thing ? ` (${thing})` : node.color ? ` (${colors[node.color].word})` : ""}`;
  return thing ?? "";
}

const ordinals = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth"];

// --- words in Russian --------------------------------------------------------------------------

/** The words of a decision tree's lines in Russian, so that a tree of "yes" and "no" needs no texts. */
const branchWordsRu: Readonly<Record<string, string>> = {
  yes: "да",
  no: "нет",
  Yes: "Да",
  No: "Нет",
};

/** ownLabels gives a tree its nodes' labels and the labels on its lines in a tongue. */
function ownLabels(s: BranchesScene, tongue: Tongue): BranchesScene {
  const words: Readonly<Record<string, string>> = tongue.lang === "ru" ? branchWordsRu : {};
  const own = (node: TreeNode): TreeNode => ({
    ...node,
    ...(node.label === undefined ? {} : { label: tongue.own(node.label) }),
    ...(node.branch === undefined ? {} : { branch: words[node.branch] ?? tongue.own(node.branch) }),
    ...(node.children ? { children: node.children.map(own) } : {}),
  });
  return { ...s, root: own(s.root) };
}

const player = noun("m", "игрок", "игрока", "игроков", "игроки");

/** Where the tree grows, and the words of each side that a sentence of it takes. */
const growRu: Record<
  Grow,
  { way: string; root: string; side: string; toward: string; by: string; of: "ins" | "gen" }
> = {
  down: {
    way: "сверху вниз",
    root: "наверху",
    side: "под ним",
    toward: "над ними",
    by: "Под",
    of: "ins",
  },
  up: {
    way: "снизу вверх",
    root: "внизу",
    side: "над ним",
    toward: "под ними",
    by: "Над",
    of: "ins",
  },
  right: {
    way: "слева направо",
    root: "слева",
    side: "справа от него",
    toward: "слева от них",
    by: "Справа от",
    of: "gen",
  },
  left: {
    way: "справа налево",
    root: "справа",
    side: "слева от него",
    toward: "справа от них",
    by: "Слева от",
    of: "gen",
  },
};

/** ordinalOf says a place in a row in the instrumental or the genitive: "первым", "третьего". */
function ordinalOf(place: number, of: "ins" | "gen"): string {
  const m = ordinalRu(place);
  if (m.endsWith("-й")) return `${m.slice(0, -1)}${of === "ins" ? "м" : "го"}`;
  if (m === "третий") return of === "ins" ? "третьим" : "третьего";
  return `${m.slice(0, -2)}${of === "ins" ? "ым" : "ого"}`;
}

/** inLevel says the row or the column of a level: "в первом ряду", "во втором столбце". */
function inLevel(depth: number, across: boolean): string {
  const m = ordinalRu(depth + 1);
  const at = m === "третий" ? "третьем" : `${m.slice(0, -2)}ом`;
  return `${at.startsWith("вт") ? "во" : "в"} ${at} ${across ? "столбце" : "ряду"}`;
}

/** nameRu says a node: its label in quotes, with its thing or the colour of its box; its thing; or "?". */
function nameRu(node: TreeNode, tongue: Tongue): string {
  if (node.ask) return "?";
  const thing = node.thing === undefined ? undefined : wordOf(node.thing, 1, tongue);
  if (node.label === undefined) return thing ?? "";
  const color = node.color ? ` (${colorsRu[node.color].m} фон)` : "";
  return `«${node.label}»${thing ? ` (${thing})` : color}`;
}

function describeRu(scene: BranchesScene, tongue: Tongue): string {
  const s = ownLabels(scene, tongue);
  const grow = s.grow ?? "down";
  const across = grow === "right" || grow === "left";
  const ru = growRu[grow];
  const all = nodesOf(s.root);
  const say = (node: TreeNode) => nameRu(node, tongue);
  if (s.bracket) {
    const leaves = leavesOf(s.root);
    const round = new Map<TreeNode, number>();
    const roundOf = (node: TreeNode): number => {
      if (!node.children) return 0;
      const r = 1 + Math.max(...node.children.map(roundOf));
      round.set(node, r);
      return r;
    };
    const last = roundOf(s.root);
    const out = [
      `Турнирная сетка на выбывание, в ней ${counted(leaves.length, player)}, ${across ? "сверху вниз" : "слева направо"}: ${listRu(leaves.map(say))}. В каждой встрече играют двое, победитель встречи стоит ${ru.toward}, а чемпион — ${ru.root}.`,
    ];
    for (let r = 1; r <= last; r++) {
      const matches = all
        .filter((o) => round.get(o.node) === r)
        .map((o) => `${listRu(o.node.children!.map(say))}, победитель: ${say(o.node)}`);
      const title = r === last ? "Финал" : `${ordinalRu(r)} круг`;
      out.push(`${title[0]!.toUpperCase()}${title.slice(1)}: ${matches.join("; ")}.`);
    }
    return out.join(" ");
  }
  /** ref names a node after "под", "над" or "справа от" so that no other node shares the words. */
  const ref = (node: TreeNode, depth: number): string => {
    const word = say(node);
    const own = node.ask ? " со знаком вопроса" : node.label === undefined ? "" : ` ${word}`;
    const thing =
      node.label === undefined && node.thing !== undefined ? nounOf(node.thing, tongue) : undefined;
    const clause = thing ? `, где нарисован${{ m: "", f: "а", n: "о" }[thing.g]} ${thing.one}` : "";
    let first = "";
    let where = "";
    if (all.filter((o) => say(o.node) === word).length > 1) {
      where = ` ${inLevel(depth, across)}`;
      const alike = all.filter((o) => o.depth === depth && say(o.node) === word);
      if (alike.length > 1)
        first = `${ordinalOf(alike.findIndex((o) => o.node === node) + 1, ru.of)} ${across ? "сверху" : "слева"} `;
    }
    return `${ru.by} ${first}${ru.of === "ins" ? "узлом" : "узла"}${own}${where}${clause}`;
  };
  const elbow = (s.lines ?? "straight") === "elbow";
  const out = [
    `Схема-дерево растёт ${ru.way}, ${ru.root} — ${s.root.ask ? "знак вопроса" : say(s.root)}; ${
      elbow ? "ломаные линии" : "линии"
    } соединяют каждый узел с узлами ${ru.side}.`,
  ];
  for (const o of all) {
    const kids = o.node.children;
    if (!kids) continue;
    const words = kids.map(
      (k) => `${say(k)}${k.branch === undefined ? "" : ` на ветке «${k.branch}»`}`,
    );
    out.push(`${ref(o.node, o.depth)}: ${listRu(words)}.`);
  }
  return out.join(" ");
}

export const branches: Kind = {
  kind: "branches",
  members: ["kind", "root", "grow", "lines", "bracket"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    if (scene.grow !== undefined) oneOf(scene.grow, grows, "grow", problems);
    if (scene.lines !== undefined) oneOf(scene.lines, lineStyles, "lines", problems);
    if (scene.bracket !== undefined && typeof scene.bracket !== "boolean")
      problems.push("bracket: must be true or false");
    const bracket = scene.bracket === true;
    const counter = { nodes: 0 };
    if (scene.root === undefined) problems.push("root: must be the top node of the tree");
    else checkNode(scene.root, "root", 0, bracket, problems, counter);
    if (counter.nodes > mostNodes)
      problems.push(`root: at most ${mostNodes} nodes in a tree; there are ${counter.nodes}`);
    if (problems.length > 0) return;
    const s = scene as unknown as BranchesScene;
    if (bracket) {
      if (!s.root.children) problems.push("root.children: a bracket needs at least one match");
      const leaves = leavesOf(s.root).filter((l) => !l.ask);
      leaves.forEach((l, i) => {
        if (leaves.findIndex((m) => same(m, l)) < i)
          problems.push(
            `root: two players are both ${name(l)}; give each player a label or thing of its own`,
          );
      });
      for (const { node, path } of nodesOf(s.root)) {
        const kids = node.children;
        if (!kids || node.ask) continue;
        if (kids.every((k) => !k.ask) && !kids.some((k) => same(k, node)))
          problems.push(
            `${path}: the winner of a match is one of its two players: ${kids.map(name).join(" or ")}`,
          );
      }
    }
    if (problems.length > 0) return;
    problems.push(...pickLook(s).problems);
  },
  draw(scene: Obj, pen: Pen) {
    const s = ownLabels(scene as unknown as BranchesScene, pen.tongue);
    const { tree, look, problems } = pickLook(s);
    // A label in another language may be too wide for the room its English fitted.
    if (pen.tongue.lang !== "en" && problems.length > 0) throw new SceneError(problems);
    for (const p of tree.placed) {
      if (p.line.length === 0) continue;
      pen.el("path", {
        d: p.line.map((q, i) => `${i === 0 ? "M" : "L"}${n(q.x)} ${n(q.y)}`).join(""),
        fill: "none",
        stroke: ink,
        "stroke-width": outline,
        "stroke-linejoin": "round",
        "stroke-linecap": "round",
        class: "edge",
      });
    }
    for (const p of tree.placed) {
      if (!p.pill) continue;
      const b = p.pill;
      pen.el("rect", {
        x: b.x,
        y: b.y,
        width: b.w,
        height: b.h,
        rx: b.h / 2,
        fill: ground,
        stroke: ink,
        "stroke-width": 1.6,
        class: "branch",
      });
      pen.text(b.x + b.w / 2, b.y + b.h / 2, p.node.branch ?? "", { size: pillFont });
    }
    for (const p of tree.placed) {
      const node = p.node;
      const b = p.box;
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      pen.add('<g class="node">');
      if (node.ask) drawThing(pen, { ask: true }, cx, cy, look.thing * 1.05);
      else if (node.thing !== undefined && node.label !== undefined) {
        drawThing(pen, node.thing, cx, b.y + look.thing / 2, thingSize(look));
        pen.text(cx, b.y + b.h - look.under / 2 - 2, node.label, { size: look.under });
      } else if (node.thing !== undefined) drawThing(pen, node.thing, cx, cy, thingSize(look));
      else {
        const color = node.color ?? "white";
        pen.el("rect", {
          x: b.x,
          y: b.y,
          width: b.w,
          height: b.h,
          rx: 9,
          fill: colors[color].fill,
          stroke: ink,
          "stroke-width": outline,
        });
        pen.text(cx, cy, node.label ?? "", { size: look.font, fill: textOn(color) });
      }
      pen.add("</g>");
    }
    return { width: tree.width, height: tree.height };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    if (tongue.lang === "ru") return describeRu(scene as unknown as BranchesScene, tongue);
    const s = ownLabels(scene as unknown as BranchesScene, tongue);
    const grow = s.grow ?? "down";
    const across = grow === "right" || grow === "left";
    const all = nodesOf(s.root);
    const line = across ? "column" : "row";
    const along = across ? "from the top" : "from the left";
    /** ref names a node so that no other node shares the words. */
    const ref = (node: TreeNode, depth: number): string => {
      const word = name(node);
      if (all.filter((o) => name(o.node) === word).length === 1) return word;
      const level = all.filter((o) => o.depth === depth);
      const alike = level.filter((o) => name(o.node) === word);
      const where = `in ${line} ${depth + 1}`;
      if (alike.length === 1) return `${word} ${where}`;
      const k = alike.findIndex((o) => o.node === node);
      return `the ${ordinals[k] ?? `${k + 1}th`} ${word} ${along} ${where}`;
    };
    const side = { down: "below", up: "above", right: "to the right of", left: "to the left of" }[
      grow
    ];
    const toward = { down: "above", up: "below", right: "to the left of", left: "to the right of" }[
      grow
    ];
    const rootAt = { down: "top", up: "bottom", right: "left", left: "right" }[grow];
    if (s.bracket) {
      const leaves = leavesOf(s.root);
      const round = new Map<TreeNode, number>();
      const roundOf = (node: TreeNode): number => {
        if (!node.children) return 0;
        const r = 1 + Math.max(...node.children.map(roundOf));
        round.set(node, r);
        return r;
      };
      const last = roundOf(s.root);
      const out = [
        `A knockout bracket of ${leaves.length} players, ${along}: ${leaves.map(name).join(", ")}. Each match joins two players, and the winner stands ${toward} them, the champion at the ${rootAt}.`,
      ];
      for (let r = 1; r <= last; r++) {
        const matches = all
          .filter((o) => round.get(o.node) === r)
          .map(
            (o) =>
              `${o.node.children!.map(name).join(" against ")}, won by ${o.node.ask ? "?" : name(o.node)}`,
          );
        out.push(`${r === last ? "The final" : `Round ${r}`}: ${matches.join("; ")}.`);
      }
      return out.join(" ");
    }
    const elbow = (s.lines ?? "straight") === "elbow";
    const out = [
      `A tree diagram growing ${grow === "down" || grow === "up" ? grow : `to the ${grow}`} from ${name(s.root)} at the ${rootAt}; ${
        elbow ? "elbow lines" : "lines"
      } join each node to the nodes ${side} it.`,
    ];
    for (const o of all) {
      const kids = o.node.children;
      if (!kids) continue;
      const words = kids
        .map((k) => `${name(k)}${k.branch !== undefined ? ` on the branch "${k.branch}"` : ""}`)
        .join(", ");
      const where = side[0]!.toUpperCase() + side.slice(1);
      out.push(`${where} ${ref(o.node, o.depth)}: ${words}.`);
    }
    return out.join(" ");
  },
};

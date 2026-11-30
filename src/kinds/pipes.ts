import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline, soft } from "../style.ts";
import { n, type P, poly } from "../svg.ts";

/**
 * Pipes: water or balls poured into funnels at the top run down through pipes
 * that fork at junctions into buckets at the bottom. A funnel shows how much
 * is poured in, as words or as the balls themselves; a junction splits what
 * comes in among its pipes, evenly, by the marks written on them, or — for
 * balls — taking turns, a switch pointing the way the next ball goes; a pipe
 * may be closed. The program lays the junctions out in rows from the pipes
 * alone: each stands above the middle of the places its pipes lead to.
 */
export const flows = ["water", "balls"] as const;
export type Flow = (typeof flows)[number];
export const rules = ["even", "turns"] as const;
export type Rule = (typeof rules)[number];

export type Way = string | { to: string; label?: string; closed?: boolean };
export type Inlet = { id: string; to: string; amount?: string; balls?: number; color?: ColorName };
export type Junction = { id: string; to: Way[]; rule?: Rule };
export type Bucket = { id: string; label?: string; ask?: boolean; color?: ColorName };
export type PipesScene = {
  kind: "pipes";
  flow?: Flow;
  inlets: Inlet[];
  junctions?: Junction[];
  buckets: Bucket[];
};

const members = ["kind", "flow", "inlets", "junctions", "buckets"] as const;
const spacing = 100;
const rowHeight = 84;
const pipeWidth = 16;
const joint = 13;
const switchSize = 17;
const funnelHeight = 34;
const ball = 18;
const mouth = 60;
const bucketHeight = 48;
const widest = 640;
const tallest = 620;
const water = "#9fd3f4";
const bucketColors: readonly ColorName[] = ["blue", "red", "green", "yellow", "purple", "orange"];

type Node = {
  id: string;
  what: "inlet" | "junction" | "bucket";
  index: number;
  rank: number;
  x: number;
  y: number;
};
type Pipe = {
  from: Node;
  to: Node;
  /** Where the pipe starts and ends: a funnel's spout, a junction's middle, a bucket's mouth. */
  a: P;
  b: P;
  label?: string;
  closed: boolean;
  /** first is the way a junction that takes turns sends the first ball. */
  first: boolean;
};
type Plan = { nodes: Map<string, Node>; pipes: Pipe[]; width: number; height: number; top: number };

const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);

function segmentGap(p: P, a: P, b: P): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l = dx * dx + dy * dy;
  const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** meet is where two segments cross, strictly inside both, or undefined. */
function meet(a: P, b: P, c: P, d: P): P | undefined {
  const r = { x: b.x - a.x, y: b.y - a.y };
  const s = { x: d.x - c.x, y: d.y - c.y };
  const cross = r.x * s.y - r.y * s.x;
  if (Math.abs(cross) < 1e-9) return undefined;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / cross;
  const u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / cross;
  if (t <= 0.02 || t >= 0.98 || u <= 0.02 || u >= 0.98) return undefined;
  return { x: a.x + t * r.x, y: a.y + t * r.y };
}

const wayTo = (w: Way) => (typeof w === "string" ? w : w.to);

/** label tags stand on a pipe a little below its junction. */
function along(pipe: Pipe, t: number): P {
  return { x: pipe.a.x + (pipe.b.x - pipe.a.x) * t, y: pipe.a.y + (pipe.b.y - pipe.a.y) * t };
}

/** A pipe's mark stands on its middle; a closed pipe that is marked too has its sign further down. */
const tagAt = (pipe: Pipe) => along(pipe, pipe.closed ? 0.4 : 0.5);
const signAt = (pipe: Pipe) => along(pipe, pipe.label ? 0.72 : 0.5);

const tagWidth = (label: string) => Math.max(28, textWidth(label, 15) + 12);

function hopperOf(k: number): { cols: number; rows: number; width: number; height: number } {
  const cols = Math.min(k, 4);
  const rows = Math.ceil(k / 4);
  return { cols, rows, width: cols * ball + 10, height: rows * ball + 8 };
}

function checkScene(scene: Obj, problems: Problems): PipesScene | undefined {
  only(scene, members, "scene", problems);
  const flow = scene.flow === undefined ? "water" : oneOf(scene.flow, flows, "flow", problems);
  const ids = new Map<string, string>();
  const name = (value: unknown, path: string, what: string) => {
    const id = text(value, `${path}.id`, problems, 3);
    if (id && ids.has(id)) problems.push(`${path}.id: "${id}" names ${ids.get(id)} too`);
    if (id) ids.set(id, what);
  };
  const inlets = list(scene.inlets, "inlets", problems, 1, 3);
  inlets.forEach((t, i) => {
    const path = `inlets[${i}]`;
    if (!isObj(t)) {
      problems.push(`${path}: must be an inlet with an id and to`);
      return;
    }
    only(t, ["id", "to", "amount", "balls", "color"], path, problems);
    name(t.id, path, "an inlet");
    if (t.amount !== undefined) text(t.amount, `${path}.amount`, problems, 6);
    if (t.balls !== undefined) {
      if (flow !== "balls")
        problems.push(`${path}.balls: only a scene of flow "balls" pours balls`);
      else int(t.balls, `${path}.balls`, problems, 1, 12);
      if (t.amount !== undefined)
        problems.push(`${path}: show the balls or write the amount, not both`);
    }
    if (t.color !== undefined) {
      if (t.balls === undefined) problems.push(`${path}.color: only balls have a colour`);
      else if (!isColor(t.color))
        problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
    }
  });
  const junctions =
    scene.junctions === undefined ? [] : list(scene.junctions, "junctions", problems, 1, 12);
  junctions.forEach((j, i) => {
    const path = `junctions[${i}]`;
    if (!isObj(j)) {
      problems.push(`${path}: must be a junction with an id and to`);
      return;
    }
    only(j, ["id", "to", "rule"], path, problems);
    name(j.id, path, "a junction");
    list(j.to, `${path}.to`, problems, 2, 3).forEach((w, k) => {
      if (typeof w === "string") return;
      const wpath = `${path}.to[${k}]`;
      if (!isObj(w)) {
        problems.push(`${wpath}: must be an id, or a way with to, label and closed`);
        return;
      }
      only(w, ["to", "label", "closed"], wpath, problems);
      if (typeof w.to !== "string") problems.push(`${wpath}.to: must be an id`);
      if (w.label !== undefined) text(w.label, `${wpath}.label`, problems, 4);
      if (w.closed !== undefined && w.closed !== true)
        problems.push(`${wpath}.closed: must be true, or left out`);
    });
    if (j.rule !== undefined) {
      const rule = oneOf(j.rule, rules, `${path}.rule`, problems);
      if (rule === "turns" && flow !== "balls")
        problems.push(`${path}.rule: water does not take turns; only balls do`);
    }
  });
  const buckets = list(scene.buckets, "buckets", problems, 1, 6);
  buckets.forEach((b, i) => {
    const path = `buckets[${i}]`;
    if (!isObj(b)) {
      problems.push(`${path}: must be a bucket with an id`);
      return;
    }
    only(b, ["id", "label", "ask", "color"], path, problems);
    name(b.id, path, "a bucket");
    if (b.label !== undefined) text(b.label, `${path}.label`, problems, 3);
    if (b.ask !== undefined && b.ask !== true)
      problems.push(`${path}.ask: must be true, or left out`);
    if (b.color !== undefined && !isColor(b.color))
      problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
  });
  if (problems.length > 0) return undefined;
  // Where each pipe goes.
  const known = (id: unknown, path: string, allowed: string[]) => {
    const what = typeof id === "string" ? ids.get(id) : undefined;
    if (!what || !allowed.includes(what)) {
      const can = [...ids].filter(([, w]) => allowed.includes(w)).map(([k]) => k);
      problems.push(`${path}: must name a junction or a bucket: ${can.join(", ")}`);
    }
  };
  inlets.forEach((t, i) => {
    known((t as Inlet).to, `inlets[${i}].to`, ["a junction", "a bucket"]);
  });
  junctions.forEach((j, i) => {
    const seen = new Set<string>();
    (j as Junction).to.forEach((w, k) => {
      const to = wayTo(w);
      known(to, `junctions[${i}].to[${k}]`, ["a junction", "a bucket"]);
      if (to === (j as Junction).id)
        problems.push(`junctions[${i}].to[${k}]: a pipe cannot lead back to its own junction`);
      if (seen.has(to))
        problems.push(`junctions[${i}].to[${k}]: another pipe of the junction leads to ${to}`);
      seen.add(to);
    });
    const ways = (j as Junction).to;
    if (ways.every((w) => typeof w !== "string" && w.closed))
      problems.push(`junctions[${i}].to: at least one pipe must stay open`);
  });
  return problems.length > 0 ? undefined : (scene as unknown as PipesScene);
}

/** plan lays the pipes out in rows and records what cannot be drawn well. */
function plan(s: PipesScene, problems: Problems): Plan | undefined {
  const junctions = s.junctions ?? [];
  const nodes = new Map<string, Node>();
  s.inlets.forEach((t, index) => {
    nodes.set(t.id, { id: t.id, what: "inlet", index, rank: 0, x: 0, y: 0 });
  });
  junctions.forEach((j, index) => {
    nodes.set(j.id, { id: j.id, what: "junction", index, rank: 1, x: 0, y: 0 });
  });
  s.buckets.forEach((b, index) => {
    nodes.set(b.id, { id: b.id, what: "bucket", index, rank: 0, x: 0, y: 0 });
  });
  const edges: { from: string; to: string; way?: Way; first: boolean }[] = [
    ...s.inlets.map((t) => ({ from: t.id, to: t.to, first: false })),
    ...junctions.flatMap((j) =>
      j.to.map((w, k) => ({
        from: j.id,
        to: wayTo(w),
        way: w,
        first: j.rule === "turns" && k === 0,
      })),
    ),
  ];
  // Rows: a junction stands a row below every place that feeds it.
  for (let round = 0; round <= junctions.length; round++) {
    let moved = false;
    for (const e of edges) {
      const a = nodes.get(e.from)!;
      const b = nodes.get(e.to)!;
      if (b.what === "junction" && b.rank < a.rank + 1) {
        b.rank = a.rank + 1;
        moved = true;
      }
    }
    if (!moved) break;
    if (round === junctions.length) {
      problems.push("junctions: the pipes go round in a loop; water only runs down");
      return undefined;
    }
  }
  junctions.forEach((j, i) => {
    if (!edges.some((e) => e.to === j.id))
      problems.push(
        `junctions[${i}]: no pipe leads into ${j.id}; join it to an inlet or a junction above`,
      );
  });
  if (problems.length > 0) return undefined;
  const last = Math.max(0, ...junctions.map((j) => nodes.get(j.id)!.rank)) + 1;
  for (const b of s.buckets) nodes.get(b.id)!.rank = last;
  // Places across: buckets in their order, every other place above the middle of where it leads.
  s.buckets.forEach((b, i) => {
    nodes.get(b.id)!.x = i * spacing;
  });
  for (let rank = last - 1; rank >= 0; rank--)
    for (const node of nodes.values()) {
      if (node.rank !== rank || node.what === "bucket") continue;
      const outs = edges.filter((e) => e.from === node.id).map((e) => nodes.get(e.to)!.x);
      node.x = outs.reduce((sum, x) => sum + x, 0) / outs.length;
    }
  // Room above the funnels for what they show.
  const head = Math.max(
    0,
    ...s.inlets.map((t) =>
      t.balls !== undefined ? hopperOf(t.balls).height + 6 : t.amount !== undefined ? 34 : 0,
    ),
  );
  const minX = Math.min(...[...nodes.values()].map((nd) => nd.x));
  const maxX = Math.max(...[...nodes.values()].map((nd) => nd.x));
  const reach = Math.max(
    mouth / 2 + 6,
    ...s.inlets.map((t) => (t.balls !== undefined ? hopperOf(t.balls).width / 2 : 0)),
    ...s.inlets.map((t) => (t.amount !== undefined ? tagWidth(t.amount) / 2 : 0)),
    funnelHeight * 0.8,
  );
  const left = margin + reach + 4 - minX;
  const top = margin + head + funnelHeight;
  for (const node of nodes.values()) {
    node.x += left;
    node.y = top + node.rank * rowHeight;
  }
  // Places of a row keep apart.
  const placed = [...nodes.values()];
  for (const a of placed)
    for (const b of placed) {
      if (a === b || a.rank !== b.rank || a.id > b.id) continue;
      const need =
        a.what === "inlet"
          ? Math.max(70, ...[a, b].map((nd) => roomOf(s, nd)))
          : a.what === "junction"
            ? 46
            : spacing;
      if (Math.abs(a.x - b.x) < need - 0.5)
        problems.push(
          `${placeName(a)} and ${placeName(b)} would stand on one spot of row ${a.rank + 1}; lead their pipes to different places, or list the buckets in another order`,
        );
    }
  if (problems.length > 0) return undefined;
  const pipes: Pipe[] = edges.map((e) => {
    const from = nodes.get(e.from)!;
    const to = nodes.get(e.to)!;
    const way = typeof e.way === "object" ? e.way : undefined;
    const pipe: Pipe = {
      from,
      to,
      a: { x: from.x, y: from.y },
      b: { x: to.x, y: to.what === "bucket" ? to.y + 6 : to.y },
      closed: way?.closed === true,
      first: e.first,
    };
    if (way?.label !== undefined) pipe.label = way.label;
    return pipe;
  });
  // A pipe passes over no place it does not join, and pipes cross clearly or not at all.
  for (const pipe of pipes) {
    for (const node of nodes.values()) {
      if (node === pipe.from || node === pipe.to) continue;
      const at = node.what === "bucket" ? { x: node.x, y: node.y + bucketHeight / 2 } : node;
      const room = node.what === "bucket" ? mouth / 2 + 8 : node.what === "inlet" ? 30 : joint + 12;
      if (segmentGap(at, pipe.a, pipe.b) < room)
        problems.push(
          `the pipe from ${pipe.from.id} to ${pipe.to.id} passes over ${placeName(node)}; lead it through a junction or list the buckets in another order`,
        );
    }
  }
  for (let i = 0; i < pipes.length; i++)
    for (let j = 0; j < i; j++) {
      const p = pipes[i]!;
      const q = pipes[j]!;
      const at = meet(p.a, p.b, q.a, q.b);
      if (!at) continue;
      const angle = Math.abs(
        Math.atan2(p.b.y - p.a.y, p.b.x - p.a.x) - Math.atan2(q.b.y - q.a.y, q.b.x - q.a.x),
      );
      const sharp = Math.min(angle, Math.PI - (angle % Math.PI));
      if (sharp < (25 * Math.PI) / 180 || [...nodes.values()].some((nd) => dist(nd, at) < 34))
        problems.push(
          `the pipes from ${p.from.id} to ${p.to.id} and from ${q.from.id} to ${q.to.id} cross where it cannot be seen clearly; list the buckets in another order`,
        );
    }
  // Marks on pipes keep clear of other pipes and of each other.
  const marks = pipes.flatMap((pipe) => [
    ...(pipe.label ? [{ pipe, at: tagAt(pipe), r: tagWidth(pipe.label) / 2 + 2 }] : []),
    ...(pipe.closed ? [{ pipe, at: signAt(pipe), r: 13 }] : []),
  ]);
  for (const m of marks) {
    for (const other of pipes)
      if (
        other !== m.pipe &&
        other.from !== m.pipe.from &&
        segmentGap(m.at, other.a, other.b) < m.r + pipeWidth / 2
      )
        problems.push(
          `the mark on the pipe from ${m.pipe.from.id} to ${m.pipe.to.id} would cover the pipe from ${other.from.id} to ${other.to.id}; list the buckets in another order`,
        );
    for (const other of marks)
      if (other !== m && other.pipe.from === m.pipe.from && dist(other.at, m.at) < m.r + other.r)
        problems.push(
          `the marks on the pipes of ${m.pipe.from.id} would overlap; spread its pipes wider or shorten the marks`,
        );
  }
  if (problems.length > 0) return undefined;
  const width = maxX + left + reach + 4 + margin;
  const height =
    top + last * rowHeight + bucketHeight + (s.buckets.some((b) => b.label) ? 30 : 4) + margin;
  if (width > widest)
    problems.push(
      `buckets: the picture would be ${Math.round(width)} px wide, at most ${widest} fit; use fewer buckets or fewer balls on a funnel`,
    );
  if (height > tallest)
    problems.push(
      `junctions: the picture would be ${Math.round(height)} px tall, at most ${tallest} fit; use fewer rows of junctions`,
    );
  if (problems.length > 0) return undefined;
  return { nodes, pipes, width, height, top };
}

function roomOf(s: PipesScene, node: Node): number {
  if (node.what !== "inlet") return 0;
  const t = s.inlets[node.index]!;
  if (t.balls !== undefined) return hopperOf(t.balls).width + 12;
  if (t.amount !== undefined) return tagWidth(t.amount) + 12;
  return 70;
}

function placeName(node: Node): string {
  return `${node.what} ${node.id}`;
}

function drawFunnel(pen: Pen, s: PipesScene, t: Inlet, at: P): void {
  const top = at.y - funnelHeight;
  const w = 56;
  const spout = pipeWidth;
  const body = [
    { x: at.x - w / 2, y: top },
    { x: at.x + w / 2, y: top },
    { x: at.x + spout / 2, y: at.y - 8 },
    { x: at.x + spout / 2, y: at.y + 2 },
    { x: at.x - spout / 2, y: at.y + 2 },
    { x: at.x - spout / 2, y: at.y - 8 },
  ];
  const wet = (s.flow ?? "water") === "water";
  pen.el("path", {
    d: poly(body),
    fill: wet ? water : soft,
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
    class: "funnel",
  });
  if (wet)
    pen.el("path", {
      d: `M${n(at.x - w * 0.32)} ${n(top + 8)}q7 -5 14 0q7 5 14 0`,
      fill: "none",
      stroke: "#ffffff",
      "stroke-width": 2.5,
      "stroke-linecap": "round",
    });
  if (t.balls !== undefined) {
    // The balls wait in a box on the funnel, in rows from the bottom up.
    const h = hopperOf(t.balls);
    const color = colors[t.color ?? "red"];
    pen.el("rect", {
      x: at.x - h.width / 2,
      y: top - h.height + 2,
      width: h.width,
      height: h.height,
      rx: 6,
      fill: soft,
      stroke: ink,
      "stroke-width": outline,
      class: "hopper",
    });
    for (let i = 0; i < t.balls; i++) {
      const row = Math.floor(i / h.cols);
      const inRow = Math.min(h.cols, t.balls - row * h.cols);
      const cx = at.x + ((i % h.cols) - (inRow - 1) / 2) * ball;
      const cy = top - 2 - ball / 2 - row * ball;
      pen.el("circle", {
        cx,
        cy,
        r: ball / 2 - 1.2,
        fill: color.fill,
        stroke: ink,
        "stroke-width": 2,
        class: "ball",
      });
    }
  } else if (t.amount !== undefined) {
    const w2 = tagWidth(t.amount);
    pen.el("rect", {
      x: at.x - w2 / 2,
      y: top - 32,
      width: w2,
      height: 26,
      rx: 7,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": 1.4,
    });
    pen.text(at.x, top - 19, t.amount, { size: 16 });
  }
}

/** handle is a bucket's handle, drawn before the pipes so that the pipe into it passes in front. */
function handle(pen: Pen, at: P): void {
  pen.el("path", {
    d: `M${n(at.x - mouth * 0.42)} ${n(at.y + 2)}C${n(at.x - mouth * 0.42)} ${n(at.y - 30)} ${n(at.x + mouth * 0.42)} ${n(at.y - 30)} ${n(at.x + mouth * 0.42)} ${n(at.y + 2)}`,
    fill: "none",
    stroke: ink,
    "stroke-width": 3,
  });
}

function drawBucket(pen: Pen, s: PipesScene, b: Bucket, index: number, at: P): void {
  const color = colors[b.color ?? bucketColors[index % bucketColors.length]!];
  const top = at.y;
  const bottomY = at.y + bucketHeight;
  const balls = s.flow === "balls";
  if (balls) {
    pen.el("rect", {
      x: at.x - mouth / 2,
      y: top,
      width: mouth,
      height: bucketHeight,
      rx: 4,
      fill: color.fill,
      stroke: ink,
      "stroke-width": outline,
      class: "bucket",
    });
    pen.el("path", {
      d: `M${n(at.x - mouth / 2)} ${n(top + 10)}H${n(at.x + mouth / 2)}`,
      stroke: color.dark,
      "stroke-width": 2.5,
    });
  } else {
    const bottom = mouth * 0.74;
    pen.el("path", {
      d: poly([
        { x: at.x - mouth / 2, y: top },
        { x: at.x + mouth / 2, y: top },
        { x: at.x + bottom / 2, y: bottomY },
        { x: at.x - bottom / 2, y: bottomY },
      ]),
      fill: color.fill,
      stroke: ink,
      "stroke-width": outline,
      "stroke-linejoin": "round",
      class: "bucket",
    });
    pen.el("rect", {
      x: at.x - mouth / 2 - 3,
      y: top - 4,
      width: mouth + 6,
      height: 9,
      rx: 4.5,
      fill: color.dark,
      stroke: ink,
      "stroke-width": outline,
    });
  }
  if (b.ask) {
    const r = 14;
    const cy = top + bucketHeight / 2 + 4;
    pen.el("circle", {
      cx: at.x,
      cy,
      r,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": 2,
      "stroke-dasharray": "4 3",
    });
    pen.text(at.x, cy, "?", { size: 19 });
  }
  if (b.label) pen.text(at.x, bottomY + 18, b.label, { size: 18 });
}

export const pipes: Kind = {
  kind: "pipes",
  members,
  check(scene: Obj, problems: Problems) {
    const typed = checkScene(scene, problems);
    if (typed) plan(typed, problems);
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as PipesScene;
    const p = plan(s, [])!;
    const wet = (s.flow ?? "water") === "water";
    if (wet) for (const b of s.buckets) handle(pen, p.nodes.get(b.id)!);
    // Each pipe whole, outline then inside, so a later pipe that crosses an earlier one
    // passes over it; the junctions then cover where pipes meet.
    for (const pipe of p.pipes) {
      const d = `M${n(pipe.a.x)} ${n(pipe.a.y)}L${n(pipe.b.x)} ${n(pipe.b.y)}`;
      pen.add('<g class="pipe">');
      pen.el("path", { d, stroke: ink, "stroke-width": pipeWidth + 2 * outline - 1 });
      pen.el("path", { d, stroke: wet ? water : soft, "stroke-width": pipeWidth - outline - 1 });
      pen.add("</g>");
    }
    for (const node of p.nodes.values()) {
      if (node.what !== "junction") continue;
      const first = p.pipes.find((pipe) => pipe.from === node && pipe.first);
      pen.el("circle", {
        cx: node.x,
        cy: node.y,
        r: first ? switchSize : joint,
        fill: first ? "#ffffff" : wet ? water : soft,
        stroke: ink,
        "stroke-width": outline,
        class: "junction",
      });
      if (first) {
        // The switch: an arrow from the middle towards the pipe the next ball takes.
        const l = dist(first.a, first.b);
        const ux = (first.b.x - first.a.x) / l;
        const uy = (first.b.y - first.a.y) / l;
        const tip = { x: node.x + ux * (switchSize - 3), y: node.y + uy * (switchSize - 3) };
        const back = { x: tip.x - ux * 9, y: tip.y - uy * 9 };
        pen.add('<g class="switch">');
        pen.el("path", {
          d: `M${n(node.x - ux * 7)} ${n(node.y - uy * 7)}L${n(back.x)} ${n(back.y)}`,
          stroke: colors.red.fill,
          "stroke-width": 4.5,
          "stroke-linecap": "round",
        });
        pen.el("path", {
          d: poly([
            tip,
            { x: back.x - uy * 6, y: back.y + ux * 6 },
            { x: back.x + uy * 6, y: back.y - ux * 6 },
          ]),
          fill: colors.red.fill,
          stroke: colors.red.fill,
          "stroke-width": 1.5,
          "stroke-linejoin": "round",
        });
        pen.add("</g>");
      }
    }
    for (const pipe of p.pipes) {
      if (pipe.label) {
        const at = tagAt(pipe);
        const w = tagWidth(pipe.label);
        pen.el("rect", {
          x: at.x - w / 2,
          y: at.y - 12,
          width: w,
          height: 24,
          rx: 7,
          fill: "#ffffff",
          stroke: ink,
          "stroke-width": 1.4,
        });
        pen.text(at.x, at.y, pipe.label, { size: 15 });
      }
      if (pipe.closed) {
        const at = signAt(pipe);
        pen.el("circle", {
          cx: at.x,
          cy: at.y,
          r: 12,
          fill: colors.red.fill,
          stroke: ink,
          "stroke-width": outline,
          class: "closed",
        });
        pen.el("rect", {
          x: at.x - 7,
          y: at.y - 2.5,
          width: 14,
          height: 5,
          rx: 1,
          fill: "#ffffff",
        });
      }
    }
    s.inlets.forEach((t) => {
      drawFunnel(pen, s, t, p.nodes.get(t.id)!);
    });
    s.buckets.forEach((b, i) => {
      drawBucket(pen, s, b, i, p.nodes.get(b.id)!);
    });
    return { width: p.width, height: p.height };
  },
  describe(scene: Obj) {
    const s = scene as unknown as PipesScene;
    const p = plan(s, [])!;
    const wet = (s.flow ?? "water") === "water";
    const junctions = s.junctions ?? [];
    const box = wet ? "bucket" : "box";
    const boxes = wet ? "buckets" : "boxes";
    const capital = (words: string) => `${words[0]!.toUpperCase()}${words.slice(1)}`;
    const boxName = (b: Bucket, i: number) => `${box} ${b.label ?? i + 1}`;
    // Funnels are told from left to right, as the picture lays them out.
    const funnels = [...s.inlets].sort((a, b) => p.nodes.get(a.id)!.x - p.nodes.get(b.id)!.x);
    const name = (id: string): string => {
      const b = s.buckets.findIndex((x) => x.id === id);
      if (b >= 0) return boxName(s.buckets[b]!, b);
      const j = junctions.findIndex((x) => x.id === id);
      if (j >= 0) return `junction ${j + 1}`;
      return funnels.length === 1
        ? "the funnel"
        : `funnel ${funnels.findIndex((t) => t.id === id) + 1}`;
    };
    const out: string[] = [];
    const list_ = s.buckets
      .map(
        (b, i) =>
          `${boxName(b, i)} (${colors[b.color ?? bucketColors[i % bucketColors.length]!].word})`,
      )
      .join(", ");
    out.push(
      `Pipes carry ${wet ? "water" : "balls"} down from ${funnels.length === 1 ? "a funnel" : `${funnels.length} funnels`} at the top into ${s.buckets.length === 1 ? `1 ${box}` : `${s.buckets.length} ${boxes}`} at the bottom, from left to right: ${list_}.`,
    );
    funnels.forEach((t) => {
      const poured =
        t.balls !== undefined
          ? ` holds ${t.balls} ${colors[t.color ?? "red"].word} ball${t.balls === 1 ? "" : "s"}`
          : t.amount !== undefined
            ? ` is marked ${t.amount}`
            : "";
      out.push(`${capital(name(t.id))}${poured}; its pipe leads to ${name(t.to)}.`);
    });
    for (const j of junctions) {
      const ways = j.to.map((w) => {
        const to = `to ${name(wayTo(w))}`;
        if (typeof w === "string") return to;
        return `${to}${w.label ? ` marked ${w.label}` : ""}${w.closed ? ", closed" : ""}`;
      });
      const turns = j.rule === "turns" ? ` A switch in it points to the pipe ${ways[0]}.` : "";
      out.push(
        `${capital(name(j.id))} splits into ${j.to.length} pipes: ${ways.join("; ")}.${turns}`,
      );
    }
    s.buckets.forEach((b, i) => {
      if (b.ask) out.push(`${capital(boxName(b, i))} has a question mark.`);
    });
    return out.join(" ");
  },
};

// The layout of a circuit, as a program draws it: switches in a column on the left, each box in
// the column after the latest of the boxes and switches that feed it, the lamps in a column on the
// right. A wire leaves its switch or box to the right along the row it stands on, runs down or up a
// channel between two columns, and enters its box or lamp from the left. A row that a wire runs
// along through a column is kept clear of the boxes of that column, so that no wire crosses a box.

/** A node of the layout: its column, the size of its body, and the nodes that feed it, in order. */
export type Node = { col: number; w: number; h: number; from: readonly number[] };

/** A wire's way: the points it passes, from the node that feeds it to the port it enters. */
export type Way = { net: number; points: { x: number; y: number }[] };

export type Layout = {
  /** The middle of each node, its body from x to x + w. */
  x: number[];
  y: number[];
  /** The ports of each node, top to bottom, with the node that feeds each. */
  ports: { y: number; from: number }[][];
  ways: Way[];
  /** Where three ways or more of one wire meet. */
  dots: { x: number; y: number }[];
  /** Where each column starts, and how many tracks each channel between columns holds. */
  cols: number[];
  tracks: number[];
  width: number;
  top: number;
  bottom: number;
};

/** How far apart the two ports of a box are. */
export const portGap = 24;
const gapV = 18;
const clear = 14;
const lineGap = 12;
const trackGap = 14;
const channelPad = 18;

/** portsOf gives the ports of a node at y, top to bottom, each with its feeding node, by their rows. */
function portsOf(node: Node, y: number, ys: readonly number[]): { y: number; from: number }[] {
  const from = [...node.from].sort((a, b) => ys[a]! - ys[b]! || a - b);
  if (from.length === 1) return [{ y, from: from[0]! }];
  return from.map((f, i) => ({
    y: y + (i - (from.length - 1) / 2) * portGap,
    from: f,
  }));
}

/**
 * nearest is the y nearest to want that keeps out of every band, each open
 * at both ends; of two as near, the lower one, so that a node placed later
 * stands below one placed before it.
 */
function nearest(want: number, bands: readonly [number, number][]): number {
  const free = (y: number) => bands.every(([a, b]) => y <= a || y >= b);
  const tries = [want, ...bands.flat()].filter((y) => free(y));
  return tries.reduce(
    (best, y) =>
      Math.abs(y - want) < Math.abs(best - want) ||
      (Math.abs(y - want) === Math.abs(best - want) && y > best)
        ? y
        : best,
    tries[0]!,
  );
}

/**
 * place gives each node its row: switches one under another, then column
 * by column each node as near as it may stand to the middle of what feeds
 * it, clear of the other nodes of its column and of the rows wires run
 * along through it, and with its ports clear of the rows of the wires that
 * come into the channel before it from further left, so that no wire into a
 * port runs along another.
 */
function place(nodes: readonly Node[], pitch: number): number[] {
  const ys: number[] = nodes.map(() => 0);
  const last = Math.max(...nodes.map((n) => n.col));
  const farthest = nodes.map(() => -1);
  nodes.forEach((v) => {
    for (const f of v.from) farthest[f] = Math.max(farthest[f]!, v.col);
  });
  let row = 0;
  nodes.forEach((v, i) => {
    if (v.col === 0) ys[i] = pitch * row++;
  });
  for (let col = 1; col <= last; col++) {
    const here = nodes
      .map((v, i) => ({ v, i }))
      .filter(({ v }) => v.col === col)
      .map(({ v, i }) => ({ i, want: v.from.reduce((s, f) => s + ys[f]!, 0) / v.from.length }))
      .sort((a, b) => a.want - b.want || a.i - b.i);
    const runs = nodes.flatMap((u, i) => (u.col < col && farthest[i]! > col ? [ys[i]!] : []));
    const coming = nodes.flatMap((u, i) => (u.col < col && farthest[i]! >= col ? [i] : []));
    const placed: number[] = [];
    for (const { i, want } of here) {
      const v = nodes[i]!;
      const h = v.h;
      const offsets = v.from.map((_, j) => (j - (v.from.length - 1) / 2) * portGap);
      const bands: [number, number][] = [
        ...coming
          .filter((u) => !v.from.includes(u))
          .flatMap((u) =>
            offsets.map((o): [number, number] => [ys[u]! - o - lineGap, ys[u]! - o + lineGap]),
          ),
        ...placed.map((j): [number, number] => {
          const d = (nodes[j]!.h + h) / 2 + gapV;
          return [ys[j]! - d, ys[j]! + d];
        }),
        ...runs.map((r): [number, number] => [r - h / 2 - clear, r + h / 2 + clear]),
      ];
      ys[i] = nearest(want, bands);
      placed.push(i);
    }
  }
  return ys;
}

type Segment = { net: number; top: number; bottom: number; enter: number[]; leave: number[] };

/**
 * crossings counts where the ways of a channel cross, with its tracks in an
 * order: a way enters from the left at its row and runs to its track, and
 * leaves its track to the right at each port; a way that runs on past the
 * channel crosses it whole.
 */
function crossings(order: readonly Segment[], through: readonly number[]): number {
  let count = 0;
  order.forEach((s, i) => {
    order.forEach((t, j) => {
      if (i === j) return;
      const inside = (y: number) => y > t.top && y < t.bottom;
      if (j < i) count += s.enter.filter((y) => inside(y)).length;
      if (j > i) count += s.leave.filter((y) => inside(y)).length;
    });
    count += through.filter((y) => y > s.top && y < s.bottom).length;
  });
  return count;
}

function permutations(k: number): number[][] {
  if (k === 0) return [[]];
  return permutations(k - 1).flatMap((p) =>
    Array.from({ length: k }, (_, at) => [...p.slice(0, at), k - 1, ...p.slice(at)]),
  );
}

/** order puts the tracks of a channel in the order with the fewest crossings, the first such one. */
function order(segments: readonly Segment[], through: readonly number[]): Segment[] {
  if (segments.length > 6) return [...segments].sort((a, b) => a.top - b.top || a.net - b.net);
  let best: Segment[] = [...segments];
  let fewest = crossings(best, through);
  for (const p of permutations(segments.length)) {
    const tried = p.map((i) => segments[i]!);
    const c = crossings(tried, through);
    if (c < fewest) {
      fewest = c;
      best = tried;
    }
  }
  return best;
}

/** dotsOf finds where three ways or more of one wire meet: a branch. */
function dotsOf(ways: readonly Way[]): { x: number; y: number }[] {
  const nets = [...new Set(ways.map((w) => w.net))].sort((a, b) => a - b);
  const out: { x: number; y: number }[] = [];
  for (const net of nets) {
    const segs = ways
      .filter((w) => w.net === net)
      .flatMap((w) => w.points.slice(1).map((p, k) => [w.points[k]!, p] as const));
    const points = new Map<string, { x: number; y: number }>();
    for (const [a, b] of segs) {
      points.set(`${a.x},${a.y}`, a);
      points.set(`${b.x},${b.y}`, b);
    }
    for (const p of points.values()) {
      const ways = new Set<string>();
      for (const [a, b] of segs) {
        const lo = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y) };
        const hi = { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y) };
        if (p.x < lo.x || p.x > hi.x || p.y < lo.y || p.y > hi.y) continue;
        if (a.y === b.y) {
          if (p.x > lo.x) ways.add("w");
          if (p.x < hi.x) ways.add("e");
        } else {
          if (p.y > lo.y) ways.add("n");
          if (p.y < hi.y) ways.add("s");
        }
      }
      if (ways.size >= 3) out.push(p);
    }
  }
  return out.sort((a, b) => a.x - b.x || a.y - b.y);
}

/** How far a level piece of wire jumps to each side where it passes over an upright one. */
export const hop = 6;

/**
 * hopsOf finds where a level piece of one wire passes over an upright piece
 * of another, which the level piece jumps over, so that a crossing never looks
 * like a branch: the point, and the wire that jumps.
 */
export function hopsOf(ways: readonly Way[]): { net: number; x: number; y: number }[] {
  const pieces = ways.flatMap((w) =>
    w.points.slice(1).map((b, k) => ({ net: w.net, a: w.points[k]!, b })),
  );
  const level = pieces.filter((p) => p.a.y === p.b.y);
  const upright = pieces.filter((p) => p.a.x === p.b.x && p.a.y !== p.b.y);
  const found = new Map<string, { net: number; x: number; y: number }>();
  for (const h of level)
    for (const v of upright) {
      if (h.net === v.net) continue;
      const x = v.a.x;
      const y = h.a.y;
      const across = x > Math.min(h.a.x, h.b.x) + hop && x < Math.max(h.a.x, h.b.x) - hop;
      const along = y > Math.min(v.a.y, v.b.y) && y < Math.max(v.a.y, v.b.y);
      if (across && along) found.set(`${h.net},${x},${y}`, { net: h.net, x, y });
    }
  return [...found.values()].sort((p, q) => p.x - q.x || p.y - q.y || p.net - q.net);
}

/**
 * layout lays a circuit out: the rows of its nodes, its columns and
 * channels, and the way of each wire. left is where the first column's
 * bodies start; widths are the widths of the columns' bodies.
 */
export function layout(
  nodes: readonly Node[],
  widths: readonly number[],
  left: number,
  pitch: number,
): Layout {
  const ys = place(nodes, pitch);
  const ports = nodes.map((v, i) => portsOf(v, ys[i]!, ys));
  const lastCol = widths.length - 1;
  // The segments of each channel: a wire that changes row there, from its row to its ports'.
  const channels: Segment[][] = widths.map(() => []);
  const through: number[][] = widths.map(() => []);
  nodes.forEach((u, src) => {
    for (let k = u.col; k < lastCol; k++) {
      const here = nodes.flatMap((v, i) =>
        v.col === k + 1
          ? ports[i]!.filter((p) => p.from === src && p.y !== ys[src]).map((p) => p.y)
          : [],
      );
      const on = nodes.some((v) => v.col > k + 1 && v.from.includes(src));
      if (here.length > 0) {
        const all = [ys[src]!, ...here];
        channels[k]!.push({
          net: src,
          top: Math.min(...all),
          bottom: Math.max(...all),
          enter: [ys[src]!],
          leave: here,
        });
      } else if (on) through[k]!.push(ys[src]!);
    }
  });
  const ordered = channels.map((segs, k) => order(segs, through[k]!));
  const tracks = ordered.map((segs) => segs.length);
  const cols: number[] = [];
  let x = left;
  widths.forEach((w, k) => {
    cols.push(x);
    x += w;
    if (k < lastCol) x += Math.max(2 * channelPad, 2 * channelPad + (tracks[k]! - 1) * trackGap);
  });
  const trackX = (k: number, net: number) => {
    const at = ordered[k]!.findIndex((s) => s.net === net);
    return cols[k]! + widths[k]! + channelPad + at * trackGap;
  };
  const right = (i: number) => cols[nodes[i]!.col]! + widths[nodes[i]!.col]!;
  const ways: Way[] = [];
  nodes.forEach((v, i) => {
    for (const p of ports[i]!) {
      const y0 = ys[p.from]!;
      const start = { x: right(p.from), y: y0 };
      const end = { x: cols[v.col]!, y: p.y };
      if (p.y === y0) ways.push({ net: p.from, points: [start, end] });
      else {
        const tx = trackX(v.col - 1, p.from);
        ways.push({
          net: p.from,
          points: [start, { x: tx, y: y0 }, { x: tx, y: p.y }, end],
        });
      }
    }
  });
  const tops = nodes.map((v, i) => ys[i]! - v.h / 2);
  const bottoms = nodes.map((v, i) => ys[i]! + v.h / 2);
  return {
    x: nodes.map((v) => cols[v.col]! + widths[v.col]! / 2),
    y: ys,
    ports,
    ways,
    dots: dotsOf(ways),
    cols,
    tracks,
    width: x,
    top: Math.min(...tops),
    bottom: Math.max(...bottoms),
  };
}

// The exact counting of chords on a circle, and the regions they cut it into. Every point stands
// at a whole step of a turn split into m equal steps, so that a point is a power of the m-th root
// of unity: whether two chords cross is the order of their ends round the circle, and whether
// three chords pass through one point inside is a polynomial in that root, which is zero exactly
// when the m-th cyclotomic polynomial divides it. No floating point decides a count.

/** A chord joins two points, each by its index among the points, the smaller first. */
export type Chord = [number, number];

const cyclotomics = new Map<number, number[]>();

/** divide divides a polynomial by a monic one with whole coefficients, from x^0 up, exactly. */
function divide(
  p: readonly number[],
  by: readonly number[],
): { quotient: number[]; rest: number[] } {
  const rest = [...p];
  const k = by.length - 1;
  const quotient = Array.from({ length: Math.max(0, rest.length - k) }, () => 0);
  for (let i = rest.length - 1; i >= k; i--) {
    const c = rest[i]!;
    if (c === 0) continue;
    quotient[i - k] = c;
    for (let j = 0; j <= k; j++) rest[i - k + j]! -= c * by[j]!;
  }
  return { quotient, rest: rest.slice(0, k) };
}

/** cyclotomic is the m-th cyclotomic polynomial: x^m - 1 divided by those of m's other divisors. */
export function cyclotomic(m: number): number[] {
  const known = cyclotomics.get(m);
  if (known) return known;
  let p = [-1, ...Array.from({ length: m - 1 }, () => 0), 1];
  for (let d = 1; d < m; d++) if (m % d === 0) p = divide(p, cyclotomic(d)).quotient;
  cyclotomics.set(m, p);
  return p;
}

/**
 * meet tells whether three chords pass through one point inside the circle, given that the first
 * two cross there: with the points as powers a, b, … of the root, the chords ab and cd cross at
 * (ab(c + d) - cd(a + b)) / (ab - cd), whose conjugate is (a + b - c - d) / (ab - cd), and that
 * point lies on the chord ef when it and ef times its conjugate add up to e + f.
 */
export function meet(m: number, [a, b]: Chord, [c, d]: Chord, [e, f]: Chord): boolean {
  const coefficients = Array.from({ length: m }, () => 0);
  const add = (sign: number, ...powers: number[]) => {
    const at = powers.reduce((s, k) => s + k, 0) % m;
    coefficients[at]! += sign;
  };
  add(1, a, b, c);
  add(1, a, b, d);
  add(-1, c, d, a);
  add(-1, c, d, b);
  add(1, e, f, a);
  add(1, e, f, b);
  add(-1, e, f, c);
  add(-1, e, f, d);
  add(-1, e, a, b);
  add(1, e, c, d);
  add(-1, f, a, b);
  add(1, f, c, d);
  return divide(coefficients, cyclotomic(m)).rest.every((c) => c === 0);
}

/** crosses tells whether two chords cross inside the circle: their ends take turns round it. */
export function crosses(at: readonly number[], [a, b]: Chord, [c, d]: Chord): boolean {
  if (a === c || a === d || b === c || b === d) return false;
  const lo = Math.min(at[a]!, at[b]!);
  const hi = Math.max(at[a]!, at[b]!);
  const inside = (k: number) => at[k]! > lo && at[k]! < hi;
  return inside(c) !== inside(d);
}

/**
 * The crossings of chords: every pair of chords that cross, and the points inside the circle
 * where they do, each point with the chords through it, two or more.
 */
export type Crossings = { pairs: [number, number][]; points: number[][] };

/** crossingsOf finds the crossings of chords whose points stand at steps at of a turn of m. */
export function crossingsOf(m: number, at: readonly number[], chords: readonly Chord[]): Crossings {
  const pairs: [number, number][] = [];
  const pairAt = new Map<string, number>();
  for (let i = 0; i < chords.length; i++)
    for (let j = i + 1; j < chords.length; j++)
      if (crosses(at, chords[i]!, chords[j]!)) {
        pairAt.set(`${i},${j}`, pairs.length);
        pairs.push([i, j]);
      }
  const root = pairs.map((_, k) => k);
  const find = (k: number): number => {
    let r = k;
    while (root[r] !== r) r = root[r]!;
    return r;
  };
  const join = (a: number, b: number) => {
    const [x, y] = [find(a), find(b)].sort((u, v) => u - v) as [number, number];
    root[y] = x;
  };
  const power = (c: Chord): Chord => [at[c[0]]!, at[c[1]]!];
  for (let i = 0; i < chords.length; i++)
    for (let j = i + 1; j < chords.length; j++) {
      const ij = pairAt.get(`${i},${j}`);
      if (ij === undefined) continue;
      for (let k = j + 1; k < chords.length; k++) {
        const ik = pairAt.get(`${i},${k}`);
        const jk = pairAt.get(`${j},${k}`);
        if (ik === undefined || jk === undefined) continue;
        if (meet(m, power(chords[i]!), power(chords[j]!), power(chords[k]!))) {
          join(ij, ik);
          join(ij, jk);
        }
      }
    }
  const groups = new Map<number, Set<number>>();
  pairs.forEach(([i, j], k) => {
    const g = groups.get(find(k)) ?? new Set<number>();
    g.add(i);
    g.add(j);
    groups.set(find(k), g);
  });
  const points = [...groups.values()].map((g) => [...g].sort((a, b) => a - b));
  return { pairs, points };
}

/**
 * regionCount is how many regions chords cut the disc into: one, and one more for each chord, and
 * one more for each further chord through a point where chords cross — k chords through a point
 * add k - 1 there, whatever their order.
 */
export function regionCount(chords: number, crossings: Crossings): number {
  return 1 + chords + crossings.points.reduce((s, p) => s + p.length - 1, 0);
}

/**
 * triangleCount is how many triangles have their three sides along chords: three chords, each two
 * meeting inside the circle or at a point of it, and not all three through one point.
 */
export function triangleCount(chords: readonly Chord[], crossings: Crossings): number {
  const pair = new Set(crossings.pairs.map(([i, j]) => `${i},${j}`));
  const pointOf = new Map<string, number>();
  crossings.points.forEach((p, k) => {
    for (const i of p) for (const j of p) if (i < j) pointOf.set(`${i},${j}`, k);
  });
  const share = (a: Chord, b: Chord) => a.filter((e) => b.includes(e));
  const meets = (i: number, j: number) =>
    pair.has(`${i},${j}`) || share(chords[i]!, chords[j]!).length > 0;
  let count = 0;
  for (let i = 0; i < chords.length; i++)
    for (let j = i + 1; j < chords.length; j++) {
      if (!meets(i, j)) continue;
      for (let k = j + 1; k < chords.length; k++) {
        if (!meets(i, k) || !meets(j, k)) continue;
        const end = share(chords[i]!, chords[j]!).filter((e) => chords[k]!.includes(e));
        const inner = pointOf.get(`${i},${j}`);
        const one =
          end.length > 0 ||
          (inner !== undefined &&
            inner === pointOf.get(`${i},${k}`) &&
            inner === pointOf.get(`${j},${k}`));
        if (!one) count++;
      }
    }
  return count;
}

// --- the regions, drawn ---------------------------------------------------------------------------

/** A point of the drawing, x to the right and y down, on a circle of radius 1 round the origin. */
export type Pt = { x: number; y: number };

/** spot is where the point at step k of m stands: clockwise from the top. */
export function spot(m: number, k: number): Pt {
  const t = (2 * Math.PI * k) / m;
  const clean = (v: number) => Math.round(v * 1e12) / 1e12;
  return { x: clean(Math.sin(t)), y: clean(-Math.cos(t)) };
}

/** A side of a region: a piece of a chord, or an arc of the circle between two points. */
export type Side = { chord: number } | { arc: [number, number] };

/** A region: its sides in order round it, its outline as a polygon, and a point well inside. */
export type Region = { sides: Side[]; outline: Pt[]; inside: Pt; room: number };

/** crossingAt is where two chords cross, as a drawing has it. */
export function crossingAt(ends: readonly Pt[], [a, b]: Chord, [c, d]: Chord): Pt {
  const [p, q, r, s] = [ends[a]!, ends[b]!, ends[c]!, ends[d]!];
  const den = (p.x - q.x) * (r.y - s.y) - (p.y - q.y) * (r.x - s.x);
  const t = ((p.x - r.x) * (r.y - s.y) - (p.y - r.y) * (r.x - s.x)) / den;
  return { x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) };
}

type Half = { to: number; edge: number; angle: number };

/**
 * regionsOf traces the regions of the disc as a drawing has them, on a circle of radius 1: the
 * points of the circle that chords end at, the crossings, the pieces of chords between them and
 * the arcs between neighbouring ends. Each region is convex, so its outline's centre of mass is
 * inside it; inside is the point of the region farthest from its sides, found on a grid.
 */
export function regionsOf(
  m: number,
  at: readonly number[],
  chords: readonly Chord[],
  crossings: Crossings,
): Region[] {
  const ends = at.map((k) => spot(m, k));
  const used = [...new Set(chords.flat())].sort((a, b) => at[a]! - at[b]!);
  if (used.length === 0) {
    const outline = arcPoints(m, at[0]!, at[0]! + m);
    return [{ sides: [], outline, inside: { x: 0, y: 0 }, room: 1 }];
  }
  // Vertices: the used points of the circle first, then the crossings.
  const where: Pt[] = [
    ...used.map((p) => ends[p]!),
    ...crossings.points.map((c) => crossingAt(ends, chords[c[0]!]!, chords[c[1]!]!)),
  ];
  const vertexOfPoint = new Map(used.map((p, i) => [p, i]));
  const edges: { a: number; b: number; side: Side }[] = [];
  chords.forEach((ch, i) => {
    const [p, q] = [ends[ch[0]]!, ends[ch[1]]!];
    const along = crossings.points
      .map((c, k) => ({ c, k }))
      .filter(({ c }) => c.includes(i))
      .map(({ k }) => {
        const v = where[used.length + k]!;
        return { v: used.length + k, t: (v.x - p.x) * (q.x - p.x) + (v.y - p.y) * (q.y - p.y) };
      })
      .sort((u, w) => u.t - w.t)
      .map((u) => u.v);
    const chain = [vertexOfPoint.get(ch[0])!, ...along, vertexOfPoint.get(ch[1])!];
    for (let k = 1; k < chain.length; k++)
      edges.push({ a: chain[k - 1]!, b: chain[k]!, side: { chord: i } });
  });
  used.forEach((p, i) => {
    const next = used[(i + 1) % used.length]!;
    edges.push({ a: i, b: (i + 1) % used.length, side: { arc: [p, next] } });
  });
  const out: Half[][] = where.map(() => []);
  const tangent = (k: number, sign: number) => {
    const t = (2 * Math.PI * k) / m;
    return Math.atan2(sign * Math.sin(t), sign * Math.cos(t));
  };
  edges.forEach((e, i) => {
    if ("arc" in e.side) {
      out[e.a]!.push({ to: e.b, edge: i, angle: tangent(at[e.side.arc[0]]!, 1) });
      out[e.b]!.push({ to: e.a, edge: i, angle: tangent(at[e.side.arc[1]]!, -1) });
      return;
    }
    const [u, w] = [where[e.a]!, where[e.b]!];
    out[e.a]!.push({ to: e.b, edge: i, angle: Math.atan2(w.y - u.y, w.x - u.x) });
    out[e.b]!.push({ to: e.a, edge: i, angle: Math.atan2(u.y - w.y, u.x - w.x) });
  });
  for (const list of out) list.sort((u, w) => u.angle - w.angle);
  const seen = new Set<string>();
  const regions: Region[] = [];
  for (let v = 0; v < out.length; v++)
    for (const h of out[v]!) {
      if (seen.has(`${v}>${h.edge}>${h.to}`)) continue;
      const sides: Side[] = [];
      const outline: Pt[] = [];
      let [from, half] = [v, h];
      for (;;) {
        seen.add(`${from}>${half.edge}>${half.to}`);
        const e = edges[half.edge]!;
        sides.push(e.side);
        if ("arc" in e.side) {
          const [s0, s1] = [at[e.side.arc[0]]!, at[e.side.arc[1]]!];
          const span = (s1 - s0 + m) % m || m;
          const pts = arcPoints(m, s0, s0 + span);
          outline.push(...(from === e.a ? pts : pts.reverse()).slice(0, -1));
        } else outline.push(where[from]!);
        // Turn at the next vertex to the half-edge just before the way back, keeping the region
        // on the same side all round.
        const list = out[half.to]!;
        const back = list.findIndex((x) => x.edge === half.edge && x.to === from);
        const next = list[(back - 1 + list.length) % list.length]!;
        from = half.to;
        half = next;
        if (from === v && half === h) break;
      }
      if (sides.every((s) => "arc" in s)) continue;
      regions.push({ sides, outline, ...inside(outline) });
    }
  return regions;
}

/** arcPoints are points along the circle from step s0 to step s1, clockwise, ends included. */
function arcPoints(m: number, s0: number, s1: number): Pt[] {
  const k = Math.max(2, Math.ceil(((s1 - s0) * 120) / m));
  return Array.from({ length: k + 1 }, (_, i) => spot(m, s0 + ((s1 - s0) * i) / k));
}

/** inside finds a point of a convex outline as far from its sides as a grid of tries finds. */
function inside(outline: readonly Pt[]): { inside: Pt; room: number } {
  // The outline runs one way round; a point inside is on the same side of every piece, so its
  // distances to the pieces, signed by the way round, are all positive.
  const area = outline.reduce((s, a, i) => {
    const b = outline[(i + 1) % outline.length]!;
    return s + a.x * b.y - b.x * a.y;
  }, 0);
  const sign = area < 0 ? 1 : -1;
  const score = (p: Pt) =>
    Math.min(
      ...outline.map((a, i) => {
        const b = outline[(i + 1) % outline.length]!;
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const len = Math.hypot(dx, dy) || 1;
        return (sign * ((p.x - a.x) * dy - (p.y - a.y) * dx)) / len;
      }),
    );
  let best = {
    x: outline.reduce((s, p) => s + p.x, 0) / outline.length,
    y: outline.reduce((s, p) => s + p.y, 0) / outline.length,
  };
  let span = Math.max(
    Math.max(...outline.map((p) => p.x)) - Math.min(...outline.map((p) => p.x)),
    Math.max(...outline.map((p) => p.y)) - Math.min(...outline.map((p) => p.y)),
  );
  for (let round = 0; round < 4; round++) {
    let top = score(best);
    const centre = best;
    for (let i = -6; i <= 6; i++)
      for (let j = -6; j <= 6; j++) {
        const p = { x: centre.x + (i * span) / 12, y: centre.y + (j * span) / 12 };
        const s = score(p);
        if (s > top + 1e-12) {
          top = s;
          best = p;
        }
      }
    span /= 4;
  }
  return { inside: best, room: score(best) };
}

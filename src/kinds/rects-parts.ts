// The exact arithmetic of rectangles cut into rectangles: fractions of whole numbers, a system of
// linear equations kept reduced, and the prover that tells whether the labels of a picture fix a
// length or an area. Every step is exact, so that a proof never rests on a rounding.

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) [x, y] = [y, x % y];
  return x;
}

/** isqrt is the whole square root of a whole number, rounded down. */
function isqrt(v: bigint): bigint {
  if (v < 2n) return v;
  let x = v;
  let y = (x + 1n) / 2n;
  while (y < x) {
    x = y;
    y = (x + v / x) / 2n;
  }
  return x;
}

/** Frac is a fraction of whole numbers, kept in lowest terms with a positive denominator. */
export class Frac {
  readonly n: bigint;
  readonly d: bigint;

  constructor(n: bigint, d = 1n) {
    const sign = d < 0n ? -1n : 1n;
    const g = gcd(n, d) || 1n;
    this.n = (sign * n) / g;
    this.d = (sign * d) / g;
  }

  static of(k: number): Frac {
    return new Frac(BigInt(k));
  }

  add(o: Frac): Frac {
    return new Frac(this.n * o.d + o.n * this.d, this.d * o.d);
  }

  sub(o: Frac): Frac {
    return new Frac(this.n * o.d - o.n * this.d, this.d * o.d);
  }

  mul(o: Frac): Frac {
    return new Frac(this.n * o.n, this.d * o.d);
  }

  div(o: Frac): Frac {
    return new Frac(this.n * o.d, this.d * o.n);
  }

  isZero(): boolean {
    return this.n === 0n;
  }

  eq(o: Frac): boolean {
    return this.n === o.n && this.d === o.d;
  }

  /** sqrt is the exact square root, if the fraction is the square of one. */
  sqrt(): Frac | undefined {
    if (this.n < 0n) return undefined;
    const a = isqrt(this.n);
    const b = isqrt(this.d);
    return a * a === this.n && b * b === this.d ? new Frac(a, b) : undefined;
  }

  toNumber(): number {
    return Number(this.n) / Number(this.d);
  }

  toString(): string {
    return this.d === 1n ? String(this.n) : `${this.n}/${this.d}`;
  }
}

const zero = new Frac(0n);

/** A linear form: the coefficient of each variable that has one. */
export type Form = Map<number, Frac>;

/** formOf adds up variables, each once, or with the coefficients given. */
export function formOf(vars: readonly number[], coef: Frac = Frac.of(1)): Form {
  const f: Form = new Map();
  for (const v of vars) f.set(v, (f.get(v) ?? zero).add(coef));
  return f;
}

/** plus adds two forms, the second times k. */
export function plus(a: Form, b: Form, k: Frac = Frac.of(1)): Form {
  const out: Form = new Map(a);
  for (const [v, c] of b) {
    const sum = (out.get(v) ?? zero).add(c.mul(k));
    if (sum.isZero()) out.delete(v);
    else out.set(v, sum);
  }
  return out;
}

type Pivot = { c: Frac; row: Form };

/**
 * System holds linear equations, Σ coefficient × variable = constant, solved for as many variables
 * as they fix: each such variable stands as a constant plus a form of the variables still free,
 * and no form names a variable solved for. A value is fixed when it reduces to a constant.
 */
export class System {
  private readonly pivots = new Map<number, Pivot>();

  /** reduce writes a form plus a constant in the free variables alone. */
  private reduce(form: Form, c: Frac): { form: Form; c: Frac } {
    let out: Form = new Map();
    let k = c;
    for (const [v, a] of form) {
      if (a.isZero()) continue;
      const p = this.pivots.get(v);
      if (p) {
        k = k.add(a.mul(p.c));
        out = plus(out, p.row, a);
      } else out = plus(out, new Map([[v, a]]));
    }
    return { form: out, c: k };
  }

  /**
   * add takes the equation form = c: "new" when it fixes more than the system did, "same" when it
   * follows from it, "contrary" when it contradicts it.
   */
  add(form: Form, c: Frac): "new" | "same" | "contrary" {
    // form = c is form − c = 0; reduce takes the constant to the side of the variables.
    const r = this.reduce(form, c.mul(Frac.of(-1)));
    if (r.form.size === 0) return r.c.isZero() ? "same" : "contrary";
    const [v, a] = [...r.form].sort((x, y) => x[0] - y[0])[0]!;
    const row: Form = new Map();
    for (const [u, b] of r.form) if (u !== v) row.set(u, b.div(a).mul(Frac.of(-1)));
    const pivot = { c: r.c.div(a).mul(Frac.of(-1)), row };
    for (const p of this.pivots.values()) {
      const b = p.row.get(v);
      if (b === undefined) continue;
      p.row.delete(v);
      p.c = p.c.add(b.mul(pivot.c));
      for (const [u, e] of row) {
        const sum = (p.row.get(u) ?? zero).add(b.mul(e));
        if (sum.isZero()) p.row.delete(u);
        else p.row.set(u, sum);
      }
    }
    this.pivots.set(v, pivot);
    return "new";
  }

  /** value is what a form comes to, when the equations fix it. */
  value(form: Form): Frac | undefined {
    const r = this.reduce(form, zero);
    return r.form.size === 0 ? r.c : undefined;
  }
}

/** A range of gaps, from the first to the one before the last. */
export type Range = readonly [number, number];

/** A region of the grid of gaps: the cells of its columns and rows. */
export type Region = { xs: Range; ys: Range };

/**
 * A quantity is a length, a form in the widths and heights of the gaps, or an area, a form in the
 * areas of the cells.
 */
export type Quantity = { length: Form } | { area: Form };

/** A label the picture shows: what it measures, its value and where the scene writes it. */
export type Given = { path: string; of: Quantity; value: Frac };

/**
 * Model is what the prover reasons with: m gaps across and n down, each a variable — the widths
 * first, 0 to m − 1, then the heights, m to m + n − 1; a cell's area is the variable a × n + b
 * of a second system. Its equations hold whatever the labels say — squares, identical parts, the
 * layers of a fold —, its regions are the rectangles whose area is their width times their
 * height, and its truth is the scene's facts, which only fix the gauge.
 */
export type Model = {
  m: number;
  n: number;
  equations: { form: Form; c: Frac }[];
  regions: Region[];
  truth: { w: Frac[]; h: Frac[] };
};

/** widthOf is the form of the width of a range of gaps across. */
export function widthOf(r: Range): Form {
  return formOf(span(r));
}

/** heightOf is the form of the height of a range of gaps down. */
export function heightOf(m: Model, r: Range): Form {
  return formOf(span(r).map((b) => m.m + b));
}

function span(r: Range): number[] {
  return Array.from({ length: r[1] - r[0] }, (_, i) => r[0] + i);
}

/** cellsOf is the form of a region's area: the sum of its cells. */
export function cellsOf(m: Model, r: Region): Form {
  const out: number[] = [];
  for (const a of span(r.xs)) for (const b of span(r.ys)) out.push(a * m.n + b);
  return formOf(out);
}

type State = { lengths: System; areas: System; gauged: boolean };

/**
 * gaugeFree tells whether every equation and label keeps its truth when every width is multiplied
 * by a number and every height divided by it: labels of areas alone, and equations each of widths
 * alone or heights alone with no constant. Then the labels fix no length, and an area they fix
 * is fixed whatever one width is: the prover may take that width from the facts.
 */
function gaugeFree(model: Model, givens: readonly Given[]): boolean {
  if (givens.some((g) => "length" in g.of)) return false;
  return model.equations.every((e) => {
    const vars = [...e.form.keys()];
    return e.c.isZero() && (vars.every((v) => v < model.m) || vars.every((v) => v >= model.m));
  });
}

/** The most rounds of reasoning the prover takes; each must fix something new. */
const rounds = 60;

/**
 * reason takes the labels and the model's equations and draws from them all it can: a region
 * whose area and width are fixed has its height fixed, and the other way round; one whose width
 * and height are both fixed has its area fixed; one whose area is fixed and whose width differs
 * from its height by a fixed length has both fixed, the one root of the square that is positive.
 * Areas add, so a sum of areas the labels fix is fixed. When nothing more follows and the labels
 * are of areas alone, one width is taken from the facts, which changes no area, and reasoning
 * goes on.
 */
function reason(model: Model, givens: readonly Given[]): State {
  const s: State = { lengths: new System(), areas: new System(), gauged: false };
  for (const e of model.equations) s.lengths.add(e.form, e.c);
  for (const g of givens) {
    if ("length" in g.of) s.lengths.add(g.of.length, g.value);
    else s.areas.add(g.of.area, g.value);
  }
  for (let round = 0; round < rounds; round++) {
    let changed = false;
    const fixed = (form: Form) => s.lengths.value(form);
    for (const r of model.regions) {
      const wForm = widthOf(r.xs);
      const hForm = heightOf(model, r.ys);
      const w = fixed(wForm);
      const h = fixed(hForm);
      const cells = cellsOf(model, r);
      if (w && h) changed = s.areas.add(cells, w.mul(h)) === "new" || changed;
      const area = s.areas.value(cells);
      if (!area || area.isZero()) continue;
      if (w && !h && !w.isZero()) changed = s.lengths.add(hForm, area.div(w)) === "new" || changed;
      if (h && !w && !h.isZero()) changed = s.lengths.add(wForm, area.div(h)) === "new" || changed;
      if (!w && !h) {
        const k = fixed(plus(wForm, hForm, Frac.of(-1)));
        // w − h = k and w × h = area: w is the positive root of w² − k w − area = 0.
        const root = k
          ?.mul(k)
          .add(area.mul(Frac.of(4)))
          .sqrt();
        if (k && root)
          changed = s.lengths.add(wForm, k.add(root).div(Frac.of(2))) === "new" || changed;
      }
    }
    if (changed) continue;
    if (s.gauged || !gaugeFree(model, givens)) break;
    const free = model.truth.w.findIndex((_, a) => !fixed(formOf([a])));
    if (free < 0) break;
    s.lengths.add(formOf([free]), model.truth.w[free]!);
    s.gauged = true;
  }
  return s;
}

/** fixedIn is what a quantity comes to once reasoned, if it is fixed: no length is, once gauged. */
function fixedIn(s: State, q: Quantity): Frac | undefined {
  if ("length" in q) return s.gauged ? undefined : s.lengths.value(q.length);
  return s.areas.value(q.area);
}

/** determine tells what each quantity comes to, by the labels given: undefined where they do not fix it. */
export function determine(
  model: Model,
  givens: readonly Given[],
  targets: readonly Quantity[],
): (Frac | undefined)[] {
  const s = reason(model, givens);
  return targets.map((t) => fixedIn(s, t));
}

/**
 * needed is the labels that fix the quantities, fewest first found: each label is left out in turn,
 * and stays out when the rest still fix every quantity. undefined when all of them do not.
 */
export function needed(
  model: Model,
  givens: readonly Given[],
  targets: readonly Quantity[],
): Given[] | undefined {
  if (determine(model, givens, targets).some((v) => v === undefined)) return undefined;
  let keep = [...givens];
  for (const g of givens) {
    const without = keep.filter((k) => k !== g);
    if (determine(model, without, targets).every((v) => v !== undefined)) keep = without;
  }
  return keep;
}

/** truthOf is what a quantity comes to by the facts. */
export function truthOf(model: Model, q: Quantity): Frac {
  const at = (v: number) => (v < model.m ? model.truth.w[v]! : model.truth.h[v - model.m]!);
  if ("length" in q) {
    let sum = zero;
    for (const [v, c] of q.length) sum = sum.add(c.mul(at(v)));
    return sum;
  }
  let sum = zero;
  for (const [cell, c] of q.area) {
    const a = Math.floor(cell / model.n);
    const b = cell % model.n;
    sum = sum.add(c.mul(model.truth.w[a]!).mul(model.truth.h[b]!));
  }
  return sum;
}

// The plans that find one different thing when nobody knows whether it is lighter or heavier: what
// is still possible of each thing, and the fewest weighings that are sure to settle what is wanted.

/** What the weighings are to settle: which thing it is, whether it is lighter or heavier, or both. */
export const aims = ["thing", "kind", "both"] as const;
export type Aim = (typeof aims)[number];

/**
 * Left is what the weighings so far leave: how many things may be either, how many the heavier one
 * alone, how many the lighter one alone, and how many are cleared. A level balance leaves things
 * open and none of one kind, and a tilted one none open.
 */
export type Left = { open: number; heavy: number; light: number; cleared: number };

/** settled tells whether nothing is left to find. */
export function settled({ open, heavy, light }: Left, aim: Aim): boolean {
  if (aim === "kind") return open === 0 && (heavy === 0 || light === 0);
  return aim === "thing" ? open + heavy + light <= 1 : 2 * open + heavy + light <= 1;
}

/**
 * tooMany tells whether more answers are left than so many weighings, of three ways each, can tell
 * apart. One thing that no pan ever held is known without its kind.
 */
function tooMany({ open, heavy, light }: Left, weighings: number, aim: Aim): boolean {
  if (aim === "kind") return false;
  const answers = heavy + light + 2 * open - (aim === "thing" && open > 0 ? 1 : 0);
  return answers > 3 ** weighings;
}

/** weighed is what a weighing leaves when the balance stays level, tips left and tips right. */
function* weighed(left: Left): Generator<Left[]> {
  const { open, heavy, light, cleared } = left;
  const all = open + heavy + light + cleared;
  const after = (o: number, h: number, l: number): Left => ({
    open: o,
    heavy: h,
    light: l,
    cleared: all - o - h - l,
  });
  // The left pan holds no fewer uncleared things than the right, for the pans can change places;
  // cleared things make up the difference.
  for (let o1 = 0; o1 <= open; o1++)
    for (let h1 = 0; h1 <= heavy; h1++)
      for (let l1 = 0; l1 <= light; l1++) {
        const on = o1 + h1 + l1;
        if (on === 0) continue;
        for (let o2 = 0; o2 <= open - o1; o2++)
          for (let h2 = 0; h2 <= heavy - h1; h2++) {
            const most = on - o2 - h2;
            for (let l2 = Math.max(0, most - cleared); l2 <= Math.min(light - l1, most); l2++)
              yield [
                after(open - o1 - o2, heavy - h1 - h2, light - l1 - l2),
                after(0, h1 + o1, l2 + o2),
                after(0, h2 + o2, l1 + o1),
              ];
          }
      }
}

const known = new Map<string, boolean>();

/** can tells whether so many weighings are sure to settle the aim, every weighing tried. */
export function can(left: Left, weighings: number, aim: Aim): boolean {
  if (settled(left, aim)) return true;
  if (weighings === 0 || tooMany(left, weighings, aim)) return false;
  const key = [left.open, left.heavy, left.light, left.cleared, weighings, aim].join();
  const told = known.get(key);
  if (told !== undefined) return told;
  let found = false;
  for (const ways of weighed(left)) {
    if (ways.some((way) => tooMany(way, weighings - 1, aim))) continue;
    found = ways.every((way) => can(way, weighings - 1, aim));
    if (found) break;
  }
  known.set(key, found);
  return found;
}

const start = (things: number): Left => ({ open: things, heavy: 0, light: 0, cleared: 0 });

/** fewestSure is the fewest weighings that are sure to settle the aim: things are three or more. */
export function fewestSure(left: Left, aim: Aim): number {
  let weighings = 0;
  while (!can(left, weighings, aim)) weighings++;
  return weighings;
}

/** mostSure is the most things that so many weighings are sure to settle, beside those cleared already. */
export function mostSure(weighings: number, cleared: number, aim: Exclude<Aim, "kind">): number {
  let open = (3 ** weighings + 1) / 2;
  while (!can({ ...start(open), cleared }, weighings, aim)) open--;
  return open;
}

/** firstPans lists how many things may go on each pan first, so that the fewest weighings still are sure. */
export function firstPans(things: number, aim: Aim): number[] {
  const rest = fewestSure(start(things), aim) - 1;
  const ways: number[] = [];
  for (let pan = 1; 2 * pan <= things; pan++) {
    const level = { open: things - 2 * pan, heavy: 0, light: 0, cleared: 2 * pan };
    const tilted = { open: 0, heavy: pan, light: pan, cleared: things - 2 * pan };
    if (can(level, rest, aim) && can(tilted, rest, aim)) ways.push(pan);
  }
  return ways;
}

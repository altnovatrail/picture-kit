/**
 * holesOf lists the places left out of a figure of squares, [row, column] from 0, that no way
 * across the sides of places left out joins to the outside: covered tells the squares of the
 * figure, by row and column.
 */
export function holesOf(covered: readonly (readonly boolean[])[]): [number, number][] {
  const rows = covered.length;
  const cols = covered[0]!.length;
  const open = new Set<string>();
  const todo: [number, number][] = [[-1, -1]];
  while (todo.length > 0) {
    const [r, c] = todo.pop()!;
    const key = `${r},${c}`;
    if (r < -1 || c < -1 || r > rows || c > cols || open.has(key) || covered[r]?.[c]) continue;
    open.add(key);
    todo.push([r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]);
  }
  return covered.flatMap((row, r) =>
    row.flatMap((on, c) => (on || open.has(`${r},${c}`) ? [] : [[r, c] as [number, number]])),
  );
}

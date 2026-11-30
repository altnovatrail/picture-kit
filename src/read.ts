// Reading a scene that came as JSON: each helper checks one member and, when
// it is wrong, records a problem with the member's path, so that a refused
// scene says exactly what to fix. The generator gets these words back.

export type Problems = string[];

export type Obj = Record<string, unknown>;

export function isObj(value: unknown): value is Obj {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** only records a problem for every member that the kind, or another reader, does not know. */
export function only(
  value: Obj,
  members: readonly string[],
  path: string,
  problems: Problems,
  of = "this kind",
): void {
  for (const key of Object.keys(value)) {
    if (!members.includes(key)) problems.push(`${path}.${key}: not a member of ${of}`);
  }
}

export function list(
  value: unknown,
  path: string,
  problems: Problems,
  least = 1,
  most = Number.POSITIVE_INFINITY,
): unknown[] {
  if (!Array.isArray(value)) {
    problems.push(`${path}: must be a list`);
    return [];
  }
  if (value.length < least) problems.push(`${path}: must hold at least ${least}`);
  if (value.length > most) problems.push(`${path}: must hold at most ${most}`);
  return value;
}

export function int(
  value: unknown,
  path: string,
  problems: Problems,
  least: number,
  most: number,
): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    problems.push(`${path}: must be a whole number`);
    return least;
  }
  if (value < least || value > most) problems.push(`${path}: must be from ${least} to ${most}`);
  return value;
}

export function text(value: unknown, path: string, problems: Problems, most = 12): string {
  if (typeof value !== "string" || value === "") {
    problems.push(`${path}: must be a text`);
    return "";
  }
  if ([...value].length > most) problems.push(`${path}: at most ${most} characters`);
  return value;
}

export function oneOf<T extends string>(
  value: unknown,
  options: readonly T[],
  path: string,
  problems: Problems,
): T {
  if (typeof value !== "string" || !(options as readonly string[]).includes(value)) {
    problems.push(`${path}: must be one of ${options.join(", ")}`);
    return options[0] as T;
  }
  return value as T;
}

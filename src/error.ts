/** SceneError is thrown for a scene that cannot be drawn or worded, with every problem it has. */
export class SceneError extends Error {
  readonly problems: readonly string[];
  constructor(problems: readonly string[]) {
    super(`the scene is refused:\n${problems.join("\n")}`);
    this.problems = problems;
  }
}

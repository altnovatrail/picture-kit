// A test file that another one imported would run its own tests a second time in that file's
// process, so what the tests share lives here.

/** uses counts how many times a picture places an emoji. */
export function uses(svg: string, code: string): number {
  return svg.split(`href="#e${code}"`).length - 1;
}

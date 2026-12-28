// A sum or a difference written as an option of a task writes it: "7200 + 45", "12 600 − 33".

/** The largest number a sum may hold. */
const most = 1_000_000;

/** A whole number from 1 on, its digits parted by threes from five digits on. */
const number = "(?:[1-9]\\d{0,3}|[1-9]\\d{1,2}(?:[ \u00a0]\\d{3})+|[1-9](?:[ \u00a0]\\d{3}){2,})";
const form = new RegExp(`^${number}(?:[ \u00a0][+−][ \u00a0]${number}){1,2}$`);

/**
 * sumOf works out a text of two or three whole numbers with + or − between them, from the left;
 * undefined for any other text, for a number in it above 1 000 000 and where it goes below 0 on the
 * way. A space may be one that keeps a line from breaking at it.
 */
export function sumOf(text: string): number | undefined {
  if (!form.test(text)) return undefined;
  let sum = 0;
  for (const term of text.replace(/[ \u00a0]/g, "").match(/[+−]?\d+/g) ?? []) {
    const value = Number(term.replace(/[+−]/, ""));
    sum += term.startsWith("−") ? -value : value;
    if (value > most || sum < 0) return undefined;
  }
  return sum;
}

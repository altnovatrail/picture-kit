// The words every kind's describe shares.

/**
 * The objects named by a plural noun alone, one of them as many: they take no article,
 * "scissors", never "a scissors".
 */
const pluralOnly = ["scissors", "glasses", "socks", "gloves", "cherries"];

/**
 * article puts "a" or "an" before words, by how their first word sounds, not
 * how it is spelt: "an orange ball", "a unicorn", "an hour", "an 8 by 3
 * rectangle", "an F"; and none before a plural noun alone: "glasses".
 */
export function article(words: string): string {
  if (pluralOnly.some((noun) => words === noun || words.startsWith(`${noun} `))) return words;
  return `${soundsVowel(words) ? "an" : "a"} ${words}`;
}

function soundsVowel(words: string): boolean {
  // A number: 8, 80, 800 …, and 11 and 18, alone or as thousands, start with a vowel's sound.
  if (/^\d/.test(words)) return /^(?:8|1[18](?:\d{3})?(?!\d))/.test(words);
  // A capital letter on its own is said by its name: "an F", "a U".
  if (/^[A-Z](?![A-Za-z])/.test(words)) return /^[AEFHILMNORSX]/.test(words);
  const w = words.toLowerCase();
  if (/^(?:hour|honest|honou?r|heir)/.test(w)) return true;
  if (/^(?:uni|use|usu|ura|eu|ewe|one\b|once)/.test(w)) return false;
  return /^[aeiou]/.test(w);
}

/** capital starts a sentence with a capital letter. */
export function capital(words: string): string {
  return words.length > 0 ? `${words[0]!.toUpperCase()}${words.slice(1)}` : words;
}

/**
 * listOf says a list the British way, with commas and "and" before the last:
 * "apples, pears and lemons". When an item has an "and" of its own, a comma
 * stands before the last "and" too, so that the items stay apart: "lanes 1
 * and 2, lanes 3 and 4, and lanes 5 and 6".
 */
export function listOf(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  const apart = items.some((item) => / and /.test(item)) ? "," : "";
  return `${items.slice(0, -1).join(", ")}${apart} and ${items[items.length - 1]}`;
}

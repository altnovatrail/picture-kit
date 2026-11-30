// The words every kind's describe shares.

/**
 * article puts "a" or "an" before words, by how their first word sounds, not
 * how it is spelt: "an orange ball", "a unicorn", "an hour", "an 8 by 3
 * rectangle", "an F".
 */
export function article(words: string): string {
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

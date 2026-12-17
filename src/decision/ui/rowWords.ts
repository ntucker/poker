/**
 * A factor's row, from the words for the value the answer used: marked "Assumed" when the player
 * didn't set it, else the words as a sentence.
 */
export function rowWords(words: string, assumed: boolean): string {
  return assumed ? `Assumed: ${words}` : words.charAt(0).toUpperCase() + words.slice(1);
}

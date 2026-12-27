/** Left as typed after a number, as in "5 kg". */
const UNIT = /^(x|kg|g|mg|ml|l|ltr|pcs?|pkts?|packs?|cm|mm|m)$/;
/** Left as typed, except at the start. */
const SMALL = /^(a|an|and|for|from|in|of|or|the|to|with)$/;

/**
 * "chicken breast 2 kg and eggs" as "Chicken Breast 2 kg and Eggs". Words that
 * already have a capital in them, like KFC or iPhone, stay as typed.
 */
export function capitalizeItems(text: string): string {
  return text.replace(/[\p{L}\p{N}][\p{L}\p{N}'’.]*/gu, (word, at: number) => {
    const before = text.slice(0, at);
    const stays =
      word !== word.toLowerCase() ||
      /^x\d/.test(word) ||
      (UNIT.test(word) && /\d\s*$/.test(before)) ||
      (SMALL.test(word) && before.trim() !== '');
    return stays ? word : word.charAt(0).toUpperCase() + word.slice(1);
  });
}

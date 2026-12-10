/** Ways to choose k of n things. */
export function choose(n: number, k: number): number {
  let ways = 1;
  for (let i = 0; i < k; i++) ways = (ways * (n - i)) / (i + 1);
  return ways;
}

/**
 * The chance a pocket pair flops three of a kind or better: at least one of
 * the two cards left in its rank among the three flop cards, out of the 50
 * cards it can't see.
 */
export function flopSetChance(): number {
  return 1 - choose(48, 3) / choose(50, 3);
}

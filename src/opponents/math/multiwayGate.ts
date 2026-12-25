/**
 * The settings of the multiway band error gate (`scripts/multiway-gate.ts`), shared with the test
 * that checks its saved verdicts against them.
 */
export const GATE_SETTINGS = {
  spotsPerKind: 40,
  /** Deals per direct simulation, on `flops` flops drawn by weight. */
  deals: 20_000,
  flops: 200,
  /** Each spot is priced at 0.05, 0.10, …, 0.50 of the pot. */
  prices: Array.from({ length: 10 }, (_, i) => (i + 1) * 0.05),
  /** The share of a kind's answers that may change beyond noise before the kind is rough (plan: 1 in 20). */
  roughShare: 1 / 20,
} as const;

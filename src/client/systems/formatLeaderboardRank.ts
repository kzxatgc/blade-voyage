const COMPACT_RANK_UNITS = [
  { value: 1_000_000_000_000_000, suffix: 'Q' },
  { value: 1_000_000_000_000, suffix: 'T' },
  { value: 1_000_000_000, suffix: 'B' },
  { value: 1_000_000, suffix: 'm' },
  { value: 1_000, suffix: 'k' },
] as const;

export function formatLeaderboardRank(rank: number): string {
  if (rank < 10_000) {
    return String(rank).padStart(4);
  }

  const unit = COMPACT_RANK_UNITS.find(({ value }) => rank >= value);
  if (!unit) {
    return String(rank).padStart(4);
  }

  return `${Math.floor(rank / unit.value)}${unit.suffix}`.padStart(4);
}

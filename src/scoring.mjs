export const SCORE_WEIGHTS = Object.freeze({
  fit: 0.4,
  prestige: 0.2,
  recency: 0.15,
  urgency: 0.15,
  network: 0.1,
});

export function calculateScore(factors) {
  const weighted = Object.entries(SCORE_WEIGHTS).reduce((total, [key, weight]) => {
    const value = Math.max(1, Math.min(10, Number(factors[key]) || 1));
    return total + value * weight;
  }, 0);

  return Math.round(weighted * 10);
}

export function opportunityScore(opportunity) {
  const raw = opportunity?.importedScore;
  const imported = raw === null || raw === undefined || raw === "" ? Number.NaN : Number(raw);
  return Number.isFinite(imported)
    ? Math.max(0, Math.min(100, Math.round(imported)))
    : calculateScore(opportunity?.factors);
}

export function priorityTier(score) {
  if (score >= 85) return "Must Apply";
  if (score >= 75) return "Strong Apply";
  if (score >= 60) return "Apply If Time";
  if (score >= 45) return "Watch / Network";
  return "Low Priority";
}

import { formatTimeDelta } from "./score.js";

export const compareCheckpointSplits = (splits = [], bestSplits = []) => splits.map((split) => {
  const best = Array.isArray(bestSplits) && bestSplits.find((entry) =>
    entry?.order === split.order && Number.isFinite(entry.elapsedSeconds) && entry.elapsedSeconds >= 0);
  if (!best) return { ...split, comparison: "Erste Zeit", improved: false };
  const delta = split.elapsedSeconds - best.elapsedSeconds;
  return {
    ...split,
    comparison: delta === 0 ? "PB eingestellt"
      : Math.abs(delta) < 0.05 ? `PB ${delta < 0 ? "−" : "+"} weniger als 0,1 s`
      : `PB ${formatTimeDelta(delta)}`,
    improved: delta < 0,
  };
});

import { isPerfectRun } from "./perfect-run.js";
import { calculateCollectionProgress } from "./collection-progress.js";

export const analyzeRun = (result) => ({
  collectionPercent: calculateCollectionProgress(result.fliesCollected, result.totalFlies).percent,
  bestCombo: Math.max(0, Number(result.bestCombo) || 0),
  flawless: result.falls === 0,
  perfect: isPerfectRun(result),
});

import { formatTime } from "./score.js";

export const compareRunWithRecord = (result, previousRecord) => {
  if (!previousRecord) return null;
  const scoreDelta = Number.isFinite(previousRecord.bestScore) && previousRecord.bestScore >= 0
    ? result.score - previousRecord.bestScore : null;
  const timeDelta = Number.isFinite(previousRecord.bestTime) && previousRecord.bestTime >= 0
    ? previousRecord.bestTime - result.elapsedSeconds : null;
  if (scoreDelta === null && timeDelta === null) return null;
  return {
    score: scoreDelta === null ? null : {
      improved: scoreDelta > 0,
      text: scoreDelta === 0 ? "Highscore eingestellt" : `${scoreDelta > 0 ? "+" : "−"}${Math.abs(scoreDelta)} Punkte`,
    },
    time: timeDelta === null ? null : {
      improved: timeDelta > 0,
      text: timeDelta === 0
        ? "Bestzeit eingestellt"
        : `${Math.abs(timeDelta) < 0.05 ? "< 0,1 s" : formatTime(Math.abs(timeDelta))} ${timeDelta > 0 ? "schneller" : "langsamer"}`,
    },
  };
};

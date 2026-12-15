const SCORE_PER_FLY = 500;
const COMPLETION_BONUS = 2000;
const ALL_FLIES_BONUS = 3000;
const MAX_TIME_BONUS = 6000;
const TIME_BONUS_PER_SECOND = 40;
export const COMBO_WINDOW = 4;
export const GOLD_TIME_LIMIT = 75;
export const SILVER_TIME_LIMIT = 120;
export const silverFlyTarget = (totalFlies) => Math.ceil(totalFlies * 0.75);

export const formatTime = (seconds) => {
  const numeric = Number(seconds);
  const tenths = Number.isFinite(numeric) ? Math.round(Math.max(0, numeric) * 10) : 0;
  const minutes = Math.floor(tenths / 600);
  const remainder = (tenths % 600) / 10;
  return `${String(minutes).padStart(2, "0")}:${remainder.toFixed(1).padStart(4, "0")}`;
};

export const calculateMedal = ({ elapsedSeconds, fliesCollected, totalFlies, falls }) => {
  if (fliesCollected === totalFlies && elapsedSeconds <= GOLD_TIME_LIMIT && falls === 0) return "Gold";
  if (fliesCollected >= silverFlyTarget(totalFlies) && elapsedSeconds <= SILVER_TIME_LIMIT) return "Silber";
  return "Bronze";
};

export const calculateScoreBreakdown = ({
  elapsedSeconds,
  fliesCollected,
  totalFlies,
  falls,
  flyScore = fliesCollected * SCORE_PER_FLY,
}) => {
  const timeBonus = Math.max(0, Math.round(MAX_TIME_BONUS - elapsedSeconds * TIME_BONUS_PER_SECOND));
  const collectionBonus = fliesCollected === totalFlies ? ALL_FLIES_BONUS : 0;
  const fallPenalty = falls * 250;
  return {
    flyScore,
    timeBonus,
    collectionBonus,
    completionBonus: COMPLETION_BONUS,
    fallPenalty,
    total: Math.max(0, flyScore + timeBonus + collectionBonus + COMPLETION_BONUS - fallPenalty),
  };
};

export const formatTimeDelta = (seconds) =>
  `${seconds <= 0 ? "−" : "+"}${formatTime(Math.abs(seconds))}`;

export const calculateFinalScore = (result) => calculateScoreBreakdown(result).total;

export class RunStats {
  constructor() {
    this.elapsedSeconds = 0;
    this.playedSeconds = 0;
    this.started = false;
    this.fliesCollected = 0;
    this.specialFlies = { gold: 0, time: 0 };
    this.flyScore = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.comboRemaining = 0;
    this.falls = 0;
    this.checkpointSplits = [];
    this.lastCheckpointPlayedSeconds = 0;
  }

  update(deltaTime, hasPlayerInput) {
    if (hasPlayerInput) this.started = true;
    if (!this.started) return;
    this.elapsedSeconds += deltaTime;
    this.playedSeconds += deltaTime;
    this.comboRemaining = Math.max(0, this.comboRemaining - deltaTime);
    if (this.comboRemaining === 0) this.combo = 0;
  }

  collectFly(type = "normal") {
    this.fliesCollected += 1;
    if (type === "gold" || type === "time") this.specialFlies[type] += 1;
    this.combo = this.comboRemaining > 0 ? this.combo + 1 : 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.comboRemaining = COMBO_WINDOW;
    const typeMultiplier = type === "gold" ? 3 : 1;
    this.flyScore += SCORE_PER_FLY * Math.min(this.combo, 4) * typeMultiplier;
    if (type === "time") this.elapsedSeconds = Math.max(0, this.elapsedSeconds - 5);
  }

  registerFall() {
    this.falls += 1;
    this.combo = 0;
    this.comboRemaining = 0;
  }

  recordCheckpoint(order) {
    const split = {
      order,
      elapsedSeconds: this.elapsedSeconds,
      sectionSeconds: this.playedSeconds - this.lastCheckpointPlayedSeconds,
    };
    this.lastCheckpointPlayedSeconds = this.playedSeconds;
    this.checkpointSplits.push(split);
    return split;
  }

  finish(totalFlies) {
    const result = {
      elapsedSeconds: this.elapsedSeconds,
      playedSeconds: this.playedSeconds,
      fliesCollected: this.fliesCollected,
      totalFlies,
      falls: this.falls,
      bestCombo: this.bestCombo,
      flyScore: this.flyScore,
      specialFlies: { ...this.specialFlies },
      checkpointSplits: this.checkpointSplits.map((split) => ({ ...split })),
    };
    const breakdown = calculateScoreBreakdown(result);
    return {
      ...result,
      medal: calculateMedal(result),
      score: breakdown.total,
      breakdown,
    };
  }
}

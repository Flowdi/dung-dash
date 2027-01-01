import { ACHIEVEMENTS, findNewAchievements } from "./achievements.js";
import { LEVELS } from "./levels.js";
import { countCampaignMissionStars } from "./missions.js";
import { isPerfectRun } from "./perfect-run.js";
import { updatePerfectStreak } from "./perfect-streak.js";
import { updateActivityStreak, updatePlayActivity } from "./play-activity.js";
import { updateDailyCompletions, updateDailyCompletionStreak, updatePerfectDailyCompletions } from "./daily-level.js";
import { updateDailyRecords } from "./daily-records.js";

const STORAGE_KEY = "dung-dash-progress-v1";

const emptyProgress = () => ({
  bestScore: 0,
  totalScore: 0,
  bestTime: null,
  totalRuns: 0,
  totalFlies: 0,
  specialFlies: { gold: 0, time: 0 },
  totalPlayTime: 0,
  totalFalls: 0,
  bestCombo: 0,
  flawlessRuns: 0,
  perfectRuns: 0,
  currentPerfectStreak: 0,
  bestPerfectStreak: 0,
  scoreRecords: 0,
  timeRecords: 0,
  activeDays: 0,
  lastActiveDate: null,
  currentActivityStreak: 0,
  bestActivityStreak: 0,
  dailyCompletions: 0,
  lastDailyDate: null,
  currentDailyStreak: 0,
  bestDailyStreak: 0,
  perfectDailyCompletions: 0,
  lastPerfectDailyDate: null,
  bestDailyScore: 0,
  bestDailyTime: null,
  dailyScoreRecords: 0,
  dailyTimeRecords: 0,
  recentRuns: [],
  preferences: { reducedMotion: false, highContrast: false, largeHud: false, focusMode: false },
  medals: { Bronze: 0, Silber: 0, Gold: 0 },
  unlockedLevels: ["bathroom-run"],
  levelRecords: {},
  achievements: [],
  selectedLevelId: "bathroom-run",
});

const LEVEL_ORDER = LEVELS.map(({ id }) => id);
const ACHIEVEMENT_IDS = new Set(ACHIEVEMENTS.map(({ id }) => id));

const migrateUnlockedLevels = (progress) => {
  const unlocked = new Set(progress.unlockedLevels ?? [LEVEL_ORDER[0]]);
  LEVEL_ORDER.slice(0, -1).forEach((levelId, index) => {
    if (progress.levelRecords?.[levelId]) unlocked.add(LEVEL_ORDER[index + 1]);
  });
  return [...unlocked];
};

export const countCompletedMissions = (progress, levels = LEVELS) =>
  countCampaignMissionStars(levels, progress.levelRecords);

const asArray = (value) => Array.isArray(value) ? value : [];
const savedDate = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
};
const savedTime = (value) => {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const time = Number(value);
  return Number.isFinite(time) && time >= 0 ? time : null;
};

const savedCount = (value) => Math.min(Number.MAX_SAFE_INTEGER, Math.floor(savedTime(value) ?? 0));

export const normalizeProgress = (saved) => {
  const source = saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
  const levelRecords = Object.fromEntries(Object.entries(source.levelRecords ?? {})
    .filter(([levelId, record]) => LEVEL_ORDER.includes(levelId) && record && typeof record === "object" && !Array.isArray(record))
    .map(([levelId, record]) => [levelId, {
      ...record,
      bestTime: savedTime(record.bestTime),
      bestSplits: asArray(record.bestSplits).filter((split) =>
        Number.isInteger(split?.order) && split.order > 0 && savedTime(split.elapsedSeconds) !== null)
        .map((split) => ({ ...split, elapsedSeconds: savedTime(split.elapsedSeconds) })),
      bestScore: savedTime(record.bestScore) === null ? null : savedCount(record.bestScore),
      attempts: record.attempts == null ? 1 : savedCount(record.attempts),
      bestCombo: savedCount(record.bestCombo),
      bestFlies: savedCount(record.bestFlies),
      flawlessRuns: savedCount(record.flawlessRuns),
      missions: [...new Set(asArray(record.missions).filter((id) => typeof id === "string"))],
    }]));
  const base = {
    ...emptyProgress(),
    ...source,
    levelRecords,
    achievements: [...new Set(asArray(source.achievements).filter((id) => ACHIEVEMENT_IDS.has(id)))],
    unlockedLevels: [...new Set([
      LEVEL_ORDER[0],
      ...asArray(source.unlockedLevels).filter((id) => LEVEL_ORDER.includes(id)),
    ])],
    medals: Object.fromEntries(["Bronze", "Silber", "Gold"].map((medal) => [
      medal,
      savedCount(source.medals?.[medal]),
    ])),
  };
  base.totalRuns = savedCount(base.totalRuns);
  base.totalScore = savedCount(base.totalScore);
  base.totalFlies = savedCount(base.totalFlies);
  base.bestScore = savedCount(base.bestScore);
  base.specialFlies = {
    gold: savedCount(source.specialFlies?.gold),
    time: savedCount(source.specialFlies?.time),
  };
  base.totalPlayTime = savedTime(base.totalPlayTime) ?? 0;
  base.totalFalls = savedCount(base.totalFalls);
  base.bestCombo = Math.max(0, Number(base.bestCombo) || 0);
  base.flawlessRuns = Math.max(0, Number(base.flawlessRuns) || 0);
  base.perfectRuns = Math.max(0, Number(base.perfectRuns) || 0);
  base.currentPerfectStreak = Math.max(0, Number(base.currentPerfectStreak) || 0);
  base.bestPerfectStreak = Math.max(base.currentPerfectStreak, Number(base.bestPerfectStreak) || 0);
  base.scoreRecords = Math.max(0, Number(base.scoreRecords) || 0);
  base.timeRecords = Math.max(0, Number(base.timeRecords) || 0);
  base.activeDays = Math.max(0, Number(base.activeDays) || 0);
  base.lastActiveDate = savedDate(source.lastActiveDate);
  base.currentActivityStreak = savedCount(base.currentActivityStreak);
  base.bestActivityStreak = Math.max(base.currentActivityStreak, savedCount(base.bestActivityStreak));
  base.dailyCompletions = savedCount(base.dailyCompletions);
  base.lastDailyDate = savedDate(source.lastDailyDate);
  // Older saves know the last completed date, but not the length of its streak.
  base.currentDailyStreak = savedCount(source.currentDailyStreak ?? (base.lastDailyDate ? 1 : 0));
  base.bestDailyStreak = Math.max(base.currentDailyStreak, savedCount(base.bestDailyStreak));
  base.perfectDailyCompletions = savedCount(base.perfectDailyCompletions);
  base.lastPerfectDailyDate = savedDate(source.lastPerfectDailyDate);
  base.bestDailyScore = savedCount(base.bestDailyScore);
  base.bestTime = savedTime(source.bestTime);
  base.bestDailyTime = savedTime(source.bestDailyTime);
  base.dailyScoreRecords = savedCount(base.dailyScoreRecords);
  base.dailyTimeRecords = savedCount(base.dailyTimeRecords);
  base.recentRuns = (Array.isArray(source.recentRuns) ? source.recentRuns : [])
    .filter((run) => run && LEVEL_ORDER.includes(run.levelId))
    .slice(0, 5)
    .map((run) => ({
      ...run,
      score: savedCount(run.score),
      elapsedSeconds: savedTime(run.elapsedSeconds),
      medal: ["Bronze", "Silber", "Gold"].includes(run.medal) ? run.medal : null,
      daily: run.daily === true,
      perfect: run.perfect === true,
      fliesCollected: savedCount(run.fliesCollected),
      totalFlies: savedCount(run.totalFlies),
      falls: savedCount(run.falls),
    }));
  base.preferences = {
    reducedMotion: source.preferences?.reducedMotion === true,
    highContrast: source.preferences?.highContrast === true,
    largeHud: source.preferences?.largeHud === true,
    focusMode: source.preferences?.focusMode === true,
  };
  base.unlockedLevels = migrateUnlockedLevels(base);
  base.selectedLevelId = base.unlockedLevels.includes(source.selectedLevelId)
    ? source.selectedLevelId
    : base.unlockedLevels[0];
  return base;
};

export class ProgressStore {
  constructor(storage, now = () => Date.now()) {
    this.storage = storage;
    this.now = now;
  }

  load() {
    try {
      const saved = JSON.parse(this.storage?.getItem(STORAGE_KEY) ?? "null");
      return normalizeProgress(saved);
    } catch {
      return emptyProgress();
    }
  }

  clear() {
    try {
      this.storage?.removeItem(STORAGE_KEY);
    } catch {
      // Auch ohne verfügbaren Speicher kann mit einem leeren Fortschritt weitergespielt werden.
    }
    return emptyProgress();
  }

  selectLevel(levelId) {
    const progress = this.load();
    if (!LEVEL_ORDER.includes(levelId) || !progress.unlockedLevels.includes(levelId)) return progress;
    const next = { ...progress, selectedLevelId: levelId };
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Die Auswahl bleibt für die aktuelle Sitzung trotzdem im Game-Objekt erhalten.
    }
    return next;
  }

  replace(progress) {
    const next = normalizeProgress(progress);
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Der validierte Stand kann in eingeschränkten Browsern nur für diese Sitzung genutzt werden.
    }
    return next;
  }

  clearRecentRuns() {
    const progress = this.load();
    return this.replace({ ...progress, recentRuns: [] });
  }

  setReducedMotion(enabled) {
    const progress = this.load();
    return this.replace({
      ...progress,
      preferences: { ...progress.preferences, reducedMotion: Boolean(enabled) },
    });
  }

  setHighContrast(enabled) {
    const progress = this.load();
    return this.replace({
      ...progress,
      preferences: { ...progress.preferences, highContrast: Boolean(enabled) },
    });
  }

  setLargeHud(enabled) {
    const progress = this.load();
    return this.replace({
      ...progress,
      preferences: { ...progress.preferences, largeHud: Boolean(enabled) },
    });
  }

  setFocusMode(enabled) {
    const progress = this.load();
    return this.replace({
      ...progress,
      preferences: { ...progress.preferences, focusMode: Boolean(enabled) },
    });
  }

  record(result, levelId = "bathroom-run", nextLevelId = null, completedMissions = [], dailyDate = null) {
    const progress = this.load();
    const previousLevelRecord = progress.levelRecords?.[levelId];
    const isNewBestTime = previousLevelRecord?.bestTime == null || result.elapsedSeconds < previousLevelRecord.bestTime;
    const isNewBestScore = result.score > (previousLevelRecord?.bestScore ?? 0);
    const completedAt = this.now();
    const perfect = isPerfectRun(result);
    const perfectStreak = updatePerfectStreak(progress.currentPerfectStreak, progress.bestPerfectStreak, perfect);
    const activity = updatePlayActivity(progress.activeDays, progress.lastActiveDate, completedAt);
    const activityStreak = updateActivityStreak(
      progress.currentActivityStreak, progress.bestActivityStreak, progress.lastActiveDate, activity.lastDate
    );
    const daily = updateDailyCompletions(progress.dailyCompletions, progress.lastDailyDate, dailyDate);
    const dailyStreak = updateDailyCompletionStreak(
      progress.currentDailyStreak, progress.bestDailyStreak, progress.lastDailyDate, dailyDate
    );
    const perfectDaily = updatePerfectDailyCompletions(
      progress.perfectDailyCompletions, progress.lastPerfectDailyDate, dailyDate, perfect
    );
    const dailyRecords = updateDailyRecords(progress, result, Boolean(dailyDate));
    const next = {
      ...progress,
      bestScore: Math.max(progress.bestScore, result.score),
      totalScore: progress.totalScore + Math.max(0, Number(result.score) || 0),
      bestTime: progress.bestTime === null ? result.elapsedSeconds : Math.min(progress.bestTime, result.elapsedSeconds),
      totalRuns: progress.totalRuns + 1,
      totalFlies: progress.totalFlies + result.fliesCollected,
      specialFlies: {
        gold: progress.specialFlies.gold + Math.max(0, Number(result.specialFlies?.gold) || 0),
        time: progress.specialFlies.time + Math.max(0, Number(result.specialFlies?.time) || 0),
      },
      totalPlayTime: progress.totalPlayTime + (savedTime(result.playedSeconds) ?? savedTime(result.elapsedSeconds) ?? 0),
      totalFalls: progress.totalFalls + Math.max(0, Number(result.falls) || 0),
      bestCombo: Math.max(progress.bestCombo, Number(result.bestCombo) || 0),
      flawlessRuns: progress.flawlessRuns + (result.falls === 0 ? 1 : 0),
      perfectRuns: progress.perfectRuns + (perfect ? 1 : 0),
      currentPerfectStreak: perfectStreak.current,
      bestPerfectStreak: perfectStreak.best,
      scoreRecords: progress.scoreRecords + (isNewBestScore ? 1 : 0),
      timeRecords: progress.timeRecords + (isNewBestTime ? 1 : 0),
      activeDays: activity.totalDays,
      lastActiveDate: activity.lastDate,
      currentActivityStreak: activityStreak.current,
      bestActivityStreak: activityStreak.best,
      dailyCompletions: daily.count,
      lastDailyDate: daily.lastDate,
      currentDailyStreak: dailyStreak.current,
      bestDailyStreak: dailyStreak.best,
      perfectDailyCompletions: perfectDaily.count,
      lastPerfectDailyDate: perfectDaily.lastDate,
      bestDailyScore: dailyRecords.bestScore,
      bestDailyTime: dailyRecords.bestTime,
      dailyScoreRecords: dailyRecords.scoreRecords,
      dailyTimeRecords: dailyRecords.timeRecords,
      recentRuns: [{
        completedAt: new Date(completedAt).toISOString(),
        levelId,
        score: Math.max(0, Number(result.score) || 0),
        elapsedSeconds: Math.max(0, Number(result.elapsedSeconds) || 0),
        medal: result.medal,
        fliesCollected: Math.max(0, Number(result.fliesCollected) || 0),
        totalFlies: Math.max(0, Number(result.totalFlies) || 0),
        falls: Math.max(0, Number(result.falls) || 0),
        perfect,
        recordFlags: { score: isNewBestScore, time: isNewBestTime },
        daily: Boolean(dailyDate),
        dailyRecordFlags: dailyRecords.flags,
      }, ...(progress.recentRuns ?? [])].slice(0, 5),
      medals: {
        ...progress.medals,
        [result.medal]: (progress.medals[result.medal] ?? 0) + 1,
      },
      unlockedLevels: [...new Set([
        ...(progress.unlockedLevels ?? ["bathroom-run"]),
        ...(nextLevelId ? [nextLevelId] : []),
      ])],
      levelRecords: {
        ...(progress.levelRecords ?? {}),
        [levelId]: {
          attempts: (previousLevelRecord?.attempts ?? 0) + 1,
          bestScore: Math.max(progress.levelRecords?.[levelId]?.bestScore ?? 0, result.score),
          bestTime: progress.levelRecords?.[levelId]?.bestTime == null
            ? result.elapsedSeconds
            : Math.min(progress.levelRecords[levelId].bestTime, result.elapsedSeconds),
          bestSplits: isNewBestTime
            ? (result.checkpointSplits ?? []).map((split) => ({ ...split }))
            : (previousLevelRecord.bestSplits ?? []),
          medal: this.bestMedal(progress.levelRecords?.[levelId]?.medal, result.medal),
          bestCombo: Math.max(previousLevelRecord?.bestCombo ?? 0, Number(result.bestCombo) || 0),
          bestFlies: Math.max(previousLevelRecord?.bestFlies ?? 0, Number(result.fliesCollected) || 0),
          flawlessRuns: (previousLevelRecord?.flawlessRuns ?? 0) + (result.falls === 0 ? 1 : 0),
          missions: [...new Set([
            ...(progress.levelRecords?.[levelId]?.missions ?? []),
            ...completedMissions,
          ])],
        },
      },
    };
    const newAchievements = findNewAchievements(next, result);
    next.achievements = [...(progress.achievements ?? []), ...newAchievements.map(({ id }) => id)];
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Das Spiel bleibt auch bei deaktiviertem oder vollem Speicher spielbar.
    }
    return {
      ...next,
      newAchievements,
      recordFlags: {
        levelScore: isNewBestScore,
        levelTime: isNewBestTime,
        dailyScore: dailyRecords.flags.score,
        dailyTime: dailyRecords.flags.time,
      },
    };
  }

  bestMedal(current, candidate) {
    const rank = { Bronze: 1, Silber: 2, Gold: 3 };
    return (rank[candidate] ?? 0) >= (rank[current] ?? 0) ? candidate : current;
  }
}

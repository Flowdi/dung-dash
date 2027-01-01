import assert from "node:assert/strict";
import test from "node:test";

import { calculateViewport } from "../src/config.js";
import { GameState } from "../src/config.js";
import { CheckPoint, Platform, Player } from "../src/entities.js";
import { InputController } from "../src/input.js";
import { createLevel } from "../src/level.js";
import { findReachedCheckpoint, resolvePlatformCollisions } from "../src/physics.js";
import {
  calculateFinalScore,
  calculateMedal,
  calculateScoreBreakdown,
  formatTime,
  formatTimeDelta,
  RunStats,
} from "../src/score.js";
import { countCompletedMissions, normalizeProgress, ProgressStore } from "../src/storage.js";
import { LEVELS } from "../src/levels.js";
import { achievementProgressText, findNewAchievements } from "../src/achievements.js";
import {
  completedMissionIds,
  evaluateMissions,
  formatMissionProgress,
  getMissionProgressState,
} from "../src/missions.js";
import { calculateCoverRect } from "../src/rendering.js";
import { Hazard, respawnAtCheckpoint } from "../src/hazards.js";
import { validateLevelDefinitions } from "../src/level-validation.js";
import { formatDifficulty } from "../src/difficulty.js";
import { chooseRandomUnlockedLevel } from "../src/level-selection.js";
import { loadSprites } from "../src/assets.js";
import { shouldPauseWhenHidden } from "../src/game.js";
import { fullscreenButtonLabel, supportsFullscreen } from "../src/fullscreen.js";
import { copyText, createRunSummary } from "../src/run-summary.js";
import { buildLevelRecordStats } from "../src/level-record.js";
import { calculateCampaignProgress } from "../src/campaign-progress.js";
import { campaignButtonLabel, chooseCampaignLevel } from "../src/campaign-selection.js";
import { describeNextLevelGoal } from "../src/level-goal.js";
import { compareRunWithRecord } from "../src/result-comparison.js";
import { buildLevelPreview } from "../src/level-preview.js";
import { calculateRouteProgress } from "../src/route-progress.js";
import { resolveReplayLevel } from "../src/run-history.js";
import { parseProgressBackup, serializeProgressBackup } from "../src/progress-backup.js";
import { calculateCareerAverages } from "../src/career-stats.js";
import { calculateCheckpointProgress } from "../src/checkpoint-progress.js";
import { buildFlyBreakdown } from "../src/fly-preview.js";
import { analyzeRun } from "../src/run-analysis.js";
import { buildPlatformBreakdown } from "../src/platform-preview.js";
import { buildPauseSummary } from "../src/pause-summary.js";
import { compareCheckpointSplits } from "../src/split-comparison.js";
import { calculateComboProgress } from "../src/combo-progress.js";
import { calculateCollectionProgress } from "../src/collection-progress.js";
import { projectCurrentMedal } from "../src/medal-projection.js";
import { buildRunImprovementTips } from "../src/run-tips.js";
import { calculateProjectedScore } from "../src/score-projection.js";
import { compareProjectedScore } from "../src/score-pace.js";
import { buildMedalRequirements } from "../src/medal-guide.js";
import { calculateBestCollection } from "../src/collection-mastery.js";
import { buildPauseHelp } from "../src/pause-help.js";
import { calculateMasteryProgress, isLevelMastered, levelMasteryLabel } from "../src/level-mastery.js";
import { isPerfectRun } from "../src/perfect-run.js";
import { buildSpecialFlySummary } from "../src/special-fly-summary.js";
import { formatRunDate } from "../src/run-date.js";
import { updatePerfectStreak } from "../src/perfect-streak.js";
import { buildDailyRecordBadges, buildRecordBadges } from "../src/record-badges.js";
import { chooseDailyLevel, dailyCompletionText, dailyLevelButtonLabel, updateDailyCompletions, updateDailyCompletionStreak, updatePerfectDailyCompletions } from "../src/daily-level.js";
import { updateDailyRecords } from "../src/daily-records.js";
import { visibleDailyStreak } from "../src/daily-level.js";

test("older daily finishes leave the newest completion and streak intact", () => {
  assert.deepEqual(updateDailyCompletions(5, "2026-11-25", "2026-11-24"), { count: 5, lastDate: "2026-11-25" });
  assert.deepEqual(updateDailyCompletionStreak(3, 4, "2026-11-25", "2026-11-24"), { current: 3, best: 4 });
  assert.equal(visibleDailyStreak(3, "2026-11-25", "2026-11-26"), 3);
  assert.equal(visibleDailyStreak(3, "2026-11-25", "2026-11-27"), 0);
});

test("legacy daily saves carry forward their last known completion day", () => {
  const progress = normalizeProgress({ dailyCompletions: 8, lastDailyDate: "2026-11-24" });
  assert.equal(progress.currentDailyStreak, 1);
  assert.equal(progress.bestDailyStreak, 1);
  assert.equal(progress.dailyCompletions, 8);
  assert.equal(normalizeProgress({}).currentDailyStreak, 0);
});

test("daily records improve independently from regular level records", () => {
  const first = updateDailyRecords({}, { score: 5000, elapsedSeconds: 80 }, true);
  assert.deepEqual(first.flags, { score: true, time: true });
  const slower = updateDailyRecords({ bestDailyScore: 5000, bestDailyTime: 80, dailyScoreRecords: 1, dailyTimeRecords: 1 },
    { score: 4500, elapsedSeconds: 90 }, true);
  assert.deepEqual(slower.flags, { score: false, time: false });
  assert.deepEqual(updateDailyRecords({}, { score: 5000, elapsedSeconds: 80 }, false).flags,
    { score: false, time: false });
});

test("daily levels are stable and only use unlocked choices", () => {
  const levels = [{ id: "one" }, { id: "two" }, { id: "three" }];
  const first = chooseDailyLevel(levels, ["one", "three"], "2026-11-16");
  assert.equal(first, chooseDailyLevel(levels, ["one", "three"], "2026-11-16"));
  assert.ok(["one", "three"].includes(first));
  assert.equal(chooseDailyLevel(levels, [], "2026-11-16"), null);
});

test("daily completions count at most once per calendar day", () => {
  assert.deepEqual(updateDailyCompletions(2, "2026-11-15", "2026-11-16"), {
    count: 3, lastDate: "2026-11-16",
  });
  assert.deepEqual(updateDailyCompletions(3, "2026-11-16", "2026-11-16"), {
    count: 3, lastDate: "2026-11-16",
  });
});

test("daily level labels preview the level and its completion", () => {
  assert.equal(dailyLevelButtonLabel("Royal Flush", false), "Tageslevel: Royal Flush");
  assert.equal(dailyLevelButtonLabel("Royal Flush", true), "✓ Tageslevel: Royal Flush");
  assert.equal(dailyLevelButtonLabel("Royal Flush", true, 3), "✓ Tageslevel: Royal Flush · Serie 3");
});

test("daily completion text distinguishes first and repeated finishes", () => {
  assert.equal(dailyCompletionText("2026-11-18", "2026-11-17"), " · Tageslevel abgeschlossen!");
  assert.equal(dailyCompletionText("2026-11-18", "2026-11-18"), " · Tageslevel erneut geschafft");
  assert.equal(dailyCompletionText(null, "2026-11-18"), "");
});

test("perfect daily completions only count once per date", () => {
  assert.deepEqual(updatePerfectDailyCompletions(1, "2026-11-17", "2026-11-18", true), {
    count: 2, lastDate: "2026-11-18",
  });
  assert.deepEqual(updatePerfectDailyCompletions(2, "2026-11-18", "2026-11-18", true), {
    count: 2, lastDate: "2026-11-18",
  });
  assert.deepEqual(updatePerfectDailyCompletions(2, "2026-11-18", "2026-11-19", false), {
    count: 2, lastDate: "2026-11-18",
  });
});

test("daily completion streaks grow once per day and reset after gaps", () => {
  assert.deepEqual(updateDailyCompletionStreak(2, 3, "2026-11-21", "2026-11-22"), { current: 3, best: 3 });
  assert.deepEqual(updateDailyCompletionStreak(3, 3, "2026-11-22", "2026-11-22"), { current: 3, best: 3 });
  assert.deepEqual(updateDailyCompletionStreak(3, 3, "2026-11-22", "2026-11-24"), { current: 1, best: 3 });
});
import { formatActivityDate, playDateKey, updateActivityStreak, updatePlayActivity } from "../src/play-activity.js";

test("career activity counts each Berlin calendar day once", () => {
  assert.deepEqual(updatePlayActivity(4, "2026-12-07", Date.UTC(2026, 11, 6, 12)),
    { totalDays: 4, lastDate: "2026-12-07" });
  const timestamp = Date.UTC(2026, 10, 13, 12);
  assert.equal(playDateKey(timestamp), "2026-11-13");
  assert.deepEqual(updatePlayActivity(4, "2026-11-13", timestamp), { totalDays: 4, lastDate: "2026-11-13" });
  assert.deepEqual(updatePlayActivity(4, "2026-11-12", timestamp), { totalDays: 5, lastDate: "2026-11-13" });
  assert.equal(formatActivityDate("2026-11-13"), "13.11.2026");
  assert.equal(formatActivityDate(null), "–");
});

test("activity streaks ignore duplicate days and reset after gaps", () => {
  assert.deepEqual(updateActivityStreak(3, 4, "2026-11-13", "2026-11-13"), { current: 3, best: 4 });
  assert.deepEqual(updateActivityStreak(3, 4, "2026-11-13", "2026-11-14"), { current: 4, best: 4 });
  assert.deepEqual(updateActivityStreak(4, 4, "2026-11-14", "2026-11-16"), { current: 1, best: 4 });
});

test("run history describes score and time records independently", () => {
  assert.deepEqual(buildRecordBadges({ score: true, time: true }), ["Score-PB", "Zeit-PB"]);
  assert.deepEqual(buildRecordBadges({ score: false, time: true }), ["Zeit-PB"]);
  assert.deepEqual(buildRecordBadges(), []);
  assert.deepEqual(buildRecordBadges(null), []);
  assert.deepEqual(buildDailyRecordBadges({ score: "false" }), []);
  assert.deepEqual(buildDailyRecordBadges({ score: true, time: false }), ["Tages-Score-PB"]);
});

test("perfect streaks grow, preserve their best and reset on misses", () => {
  assert.deepEqual(updatePerfectStreak(1, 1, true), { current: 2, best: 2 });
  assert.deepEqual(updatePerfectStreak(2, 4, false), { current: 0, best: 4 });
});

test("run dates use a compact German history format", () => {
  assert.equal(formatRunDate(null), "");
  assert.equal(formatRunDate(undefined), "");
  assert.equal(formatRunDate("2026-11-07T12:30:00.000Z"), "07.11.2026, 13:30");
  assert.equal(formatRunDate("invalid"), "");
});

test("result summaries normalize special fly counts", () => {
  assert.deepEqual(buildSpecialFlySummary({ gold: 2, time: 1 }), [
    ["Goldfliegen", 2], ["Zeitfliegen", 1],
  ]);
  assert.deepEqual(buildSpecialFlySummary(), [["Goldfliegen", 0], ["Zeitfliegen", 0]]);
});

test("perfect runs require every fly and no falls", () => {
  assert.equal(isPerfectRun({ fliesCollected: 10, totalFlies: 10, falls: 0 }), true);
  assert.equal(isPerfectRun({ fliesCollected: 9, totalFlies: 10, falls: 0 }), false);
  assert.equal(isPerfectRun({ fliesCollected: 10, totalFlies: 10, falls: 1 }), false);
});

test("level mastery requires gold, every mission and every fly", () => {
  assert.equal(isLevelMastered({ missions: [{ id: "required" }], flies: [] },
    { medal: "Gold", missions: ["obsolete"] }), false);
  const level = { id: "test", flies: [{}, {}], missions: [{ id: "a" }, { id: "b" }] };
  const record = { medal: "Gold", bestFlies: 2, missions: ["a", "b"] };
  assert.equal(isLevelMastered(level, record), true);
  assert.equal(isLevelMastered(level, { ...record, bestFlies: 1 }), false);
  assert.deepEqual(calculateMasteryProgress({ levelRecords: { test: record } }, [level]), {
    masteredLevels: 1, totalLevels: 1, percent: 100,
  });
  assert.deepEqual(calculateMasteryProgress({}, []), { masteredLevels: 0, totalLevels: 0, percent: 0 });
  assert.equal(levelMasteryLabel(level, record), "🏆 Level gemeistert");
});

test("pause help lists shortcuts and only offers reachable checkpoint actions", () => {
  assert.match(buildPauseHelp(), /R Level neu starten/);
  assert.doesNotMatch(buildPauseHelp(), /C zum Checkpoint/);
  assert.match(buildPauseHelp({ hasCheckpoint: true }), /C zum Checkpoint/);
});

test("collection mastery clamps saved values and reports completion", () => {
  assert.deepEqual(calculateBestCollection(199, 200), { collected: 199, percent: 99, complete: false });
  assert.deepEqual(calculateBestCollection(8, 10), { collected: 8, percent: 80, complete: false });
  assert.deepEqual(calculateBestCollection(15, 10), { collected: 10, percent: 100, complete: true });
});

test("medal guide translates scoring rules for the selected fly count", () => {
  const requirements = buildMedalRequirements(11);
  assert.equal(requirements[0].requirement, "Alle 11 Fliegen · höchstens 75 Sekunden · keine Treffer");
  assert.equal(requirements[1].requirement, "Mindestens 9 Fliegen · höchstens 120 Sekunden");
  assert.equal(requirements[2].requirement, "Level erfolgreich abschließen");
});

test("score pace compares the projection with the cached level highscore", () => {
  assert.deepEqual(compareProjectedScore(8000, undefined), {
    hasRecord: false, ahead: false, text: "Noch kein Level-Highscore",
  });
  assert.deepEqual(compareProjectedScore(0, 0), {
    hasRecord: true, ahead: false, text: "Highscore eingestellt",
  });
  assert.deepEqual(compareProjectedScore(12000, 10500), {
    hasRecord: true, ahead: true, text: "+1500 zum Highscore",
  });
  assert.deepEqual(compareProjectedScore(9000, 10500), {
    hasRecord: true, ahead: false, text: "−1500 zum Highscore",
  });
});

test("score projection uses the same complete formula as final scoring", () => {
  const stats = { elapsedSeconds: 50, fliesCollected: 10, flyScore: 7500, falls: 1 };
  assert.equal(calculateProjectedScore(stats, 10), calculateFinalScore({
    ...stats,
    totalFlies: 10,
  }));
});

test("run tips prioritize collection, clean play and combo improvement", () => {
  assert.deepEqual(buildRunImprovementTips({ totalFlies: 2, fliesCollected: 2, falls: 0, bestCombo: 2, elapsedSeconds: 80 }),
    ["In höchstens 75 Sekunden abschließen, um die Goldzeit zu erfüllen."]);
  assert.deepEqual(buildRunImprovementTips({
    totalFlies: 10, fliesCollected: 8, falls: 2, bestCombo: 2, elapsedSeconds: 90,
  }), [
    "Noch 2 Fliegen sammeln.",
    "Ohne Treffer bleibt die Goldmedaille erreichbar.",
    "Fliegen schneller nacheinander sammeln, um ×4 zu erreichen.",
  ]);
  assert.deepEqual(buildRunImprovementTips({
    totalFlies: 10, fliesCollected: 10, falls: 0, bestCombo: 4, elapsedSeconds: 70,
  }), ["Perfekter Lauf – jetzt zählt nur noch ein neuer persönlicher Rekord!"]);
});

test("live medal projection follows collection, time and falls", () => {
  assert.equal(projectCurrentMedal({
    elapsedSeconds: 40, fliesCollected: 20, falls: 0,
  }, 20), "Gold");
  assert.equal(projectCurrentMedal({
    elapsedSeconds: 80, fliesCollected: 15, falls: 1,
  }, 20), "Silber");
  assert.equal(projectCurrentMedal({
    elapsedSeconds: 130, fliesCollected: 20, falls: 0,
  }, 20), "Bronze");
});

test("collection progress handles partial, complete and empty levels", () => {
  assert.deepEqual(calculateCollectionProgress(199, 200), { percent: 99, complete: false });
  assert.equal(analyzeRun({ fliesCollected: 199, totalFlies: 200 }).collectionPercent, 99);
  assert.deepEqual(calculateCollectionProgress(3, 12), { percent: 25, complete: false });
  assert.deepEqual(calculateCollectionProgress(12, 12), { percent: 100, complete: true });
  assert.deepEqual(calculateCollectionProgress(0, 0), { percent: 100, complete: true });
});

test("combo progress exposes a clamped countdown percentage", () => {
  assert.deepEqual(calculateComboProgress(0.001), { active: true, percent: 1 });
  assert.deepEqual(calculateComboProgress(4), { active: true, percent: 100 });
  assert.deepEqual(calculateComboProgress(2), { active: true, percent: 50 });
  assert.deepEqual(calculateComboProgress(0), { active: false, percent: 0 });
});

test("checkpoint results compare every split with its personal best", () => {
  const [tiny] = compareCheckpointSplits([{ order: 1, elapsedSeconds: 9.99 }], [{ order: 1, elapsedSeconds: 10 }]);
  assert.equal(tiny.comparison, "PB − weniger als 0,1 s");
  assert.equal(tiny.improved, true);
  const split = { order: 1, elapsedSeconds: 10 };
  assert.equal(compareCheckpointSplits([split], [null, { order: 1, elapsedSeconds: "unknown" }])[0].comparison, "Erste Zeit");
  assert.equal(compareCheckpointSplits([split], null)[0].comparison, "Erste Zeit");
  const compared = compareCheckpointSplits([
    { order: 1, elapsedSeconds: 20, sectionSeconds: 20 },
    { order: 2, elapsedSeconds: 45, sectionSeconds: 25 },
    { order: 3, elapsedSeconds: 70, sectionSeconds: 25 },
  ], [
    { order: 1, elapsedSeconds: 22 },
    { order: 2, elapsedSeconds: 45 },
  ]);
  assert.equal(compared[0].comparison, "PB −00:02.0");
  assert.equal(compared[0].improved, true);
  assert.equal(compared[1].comparison, "PB eingestellt");
  assert.equal(compared[2].comparison, "Erste Zeit");
});

test("pause summary captures the complete current run state", () => {
  const bonusRun = buildPauseSummary({ checkpoints: [], flies: [] }, { elapsedSeconds: 7, playedSeconds: 12 });
  assert.match(bonusRun, /Spielzeit ohne Zeitbonus 00:12\.0/);
  const level = {
    mode: "horizontal",
    spawn: { x: 0, y: 0 },
    player: { position: { x: 50, y: 0 } },
    flies: [{}, {}, {}, {}],
    checkpoints: [
      { order: 1, claimed: true, position: { x: 50, y: 0 } },
      { order: 2, claimed: false, position: { x: 100, y: 0 } },
    ],
  };
  assert.equal(buildPauseSummary(level, {
    elapsedSeconds: 65.4, fliesCollected: 3, falls: 1,
  }), "Zeit 01:05.4 · Fliegen 3/4 · Toiletten 1/2 · Strecke 50% · Treffer 1");
});

test("platform previews group related mechanics and omit absent types", () => {
  assert.deepEqual(buildPlatformBreakdown([
    [0, 0], [1, 0, "bounce"], [2, 0, "moving-x"], [3, 0, "moving-y"],
    [4, 0, "conveyor-left"], [5, 0, "timed"],
  ]), [
    { type: "normal", count: 1, label: "Fest", effect: "solide" },
    { type: "bounce", count: 1, label: "Sprung", effect: "katapultiert" },
    { type: "moving", count: 2, label: "Beweglich", effect: "fährt eine Route" },
    { type: "timed", count: 1, label: "Zeit", effect: "verschwindet" },
    { type: "conveyor", count: 1, label: "Förderband", effect: "schiebt seitlich" },
  ]);
});

test("run analysis summarizes collection, combo and clean play", () => {
  assert.deepEqual(analyzeRun({
    fliesCollected: 9, totalFlies: 12, bestCombo: 4, falls: 0,
  }), { collectionPercent: 75, bestCombo: 4, flawless: true, perfect: false });
  assert.equal(analyzeRun({ fliesCollected: 12, totalFlies: 12, bestCombo: 4, falls: 0 }).perfect, true);
  assert.deepEqual(analyzeRun({
    fliesCollected: 0, totalFlies: 0, bestCombo: 0, falls: 2,
  }), { collectionPercent: 100, bestCombo: 0, flawless: false, perfect: false });
});

test("fly previews count every collectible type and explain its effect", () => {
  assert.deepEqual(buildFlyBreakdown([
    [0, 0], [1, 0, "normal"], [2, 0, "gold"], [3, 0, "time"], [4, 0, "gold"],
  ]), [
    { type: "normal", label: "Normal", effect: "500 Punkte", count: 2 },
    { type: "gold", label: "Gold", effect: "dreifacher Wert", count: 2 },
    { type: "time", label: "Zeit", effect: "−5 Sekunden", count: 1 },
  ]);
});

test("checkpoint progress counts reached toilets", () => {
  assert.deepEqual(calculateCheckpointProgress([
    { claimed: true }, { claimed: false }, { claimed: true },
  ]), { reached: 2, total: 3 });
  assert.deepEqual(calculateCheckpointProgress(), { reached: 0, total: 0 });
});

test("career averages remain useful before and after completed runs", () => {
  assert.deepEqual(calculateCareerAverages({ totalRuns: 0 }), { score: 0, falls: 0 });
  assert.deepEqual(calculateCareerAverages({ totalRuns: 4, totalScore: 42000, totalFalls: 5 }), {
    score: 10500,
    falls: 1.3,
  });
});

test("progress backups round-trip and reject unrelated JSON", () => {
  const progress = { totalRuns: 7, unlockedLevels: ["bathroom-run"] };
  assert.deepEqual(parseProgressBackup(serializeProgressBackup(progress)), progress);
  assert.throws(() => parseProgressBackup("not json"), /gültiges JSON/);
  assert.throws(() => parseProgressBackup('{"format":"other","version":1,"progress":{}}'),
    /Dung-Dash-Version/);
});

test("run history only replays known unlocked levels", () => {
  assert.equal(resolveReplayLevel([{ id: "one" }], {}, "one"), null);
  const levels = [{ id: "one" }, { id: "two" }];
  const progress = { unlockedLevels: ["one"] };
  assert.equal(resolveReplayLevel(levels, progress, "one"), "one");
  assert.equal(resolveReplayLevel(levels, progress, "two"), null);
  assert.equal(resolveReplayLevel(levels, progress, "unknown"), null);
});

test("route progress follows horizontal and vertical level direction", () => {
  const checkpoint = { order: 1, position: { x: 900, y: 100 } };
  assert.equal(calculateRouteProgress({
    mode: "horizontal", spawn: { x: 100, y: 500 }, player: { position: { x: 500, y: 500 } }, checkpoints: [checkpoint],
  }), 50);
  assert.equal(calculateRouteProgress({
    mode: "vertical", spawn: { x: 100, y: 900 }, player: { position: { x: 100, y: 500 } }, checkpoints: [checkpoint],
  }), 50);
});

test("level previews summarize route and gameplay scope", () => {
  assert.deepEqual(buildLevelPreview({
    mode: "vertical",
    width: 1200,
    height: 4200,
    flies: [1, 2, 3],
    checkpoints: [1, 2],
    hazards: [1],
  }), [
    ["Route", "Vertikal"],
    ["Größe", "1.200 × 4.200"],
    ["Fliegen", 3],
    ["Checkpoints", 2],
    ["Gefahren", 1],
  ]);
});

test("run comparisons explain gains and losses against personal records", () => {
  assert.equal(compareRunWithRecord({ score: 100, elapsedSeconds: 10 }, {}), null);
  assert.equal(compareRunWithRecord({ score: 100, elapsedSeconds: 10 }, { bestTime: 11 }).score, null);
  assert.equal(compareRunWithRecord({ score: 100, elapsedSeconds: 10 }, null), null);
  assert.deepEqual(compareRunWithRecord({ score: 100, elapsedSeconds: 10 }, { bestTime: 10.02 }).time,
    { improved: true, text: "< 0,1 s schneller" });
  const improved = compareRunWithRecord({ score: 12000, elapsedSeconds: 58 }, {
    bestScore: 10500,
    bestTime: 61.5,
  });
  assert.deepEqual(improved.score, { improved: true, text: "+1500 Punkte" });
  assert.deepEqual(improved.time, { improved: true, text: "00:03.5 schneller" });
  const behind = compareRunWithRecord({ score: 9000, elapsedSeconds: 65 }, {
    bestScore: 10500,
    bestTime: 61.5,
  });
  assert.deepEqual(behind.score, { improved: false, text: "−1500 Punkte" });
  assert.deepEqual(behind.time, { improved: false, text: "00:03.5 langsamer" });
});

test("level goals guide players from first finish to missions and gold", () => {
  assert.equal(describeNextLevelGoal({ missions: [{ id: "flies", label: "Fliegen sammeln" }] },
    { missions: { flies: true } }), "Nächstes Ziel: Fliegen sammeln");
  const level = { flies: [{}, {}, {}], missions: [
    { id: "flies", label: "Sammle alle Fliegen" },
    { id: "speed", label: "Schaffe das Zeitlimit" },
  ] };
  assert.equal(describeNextLevelGoal(level, null), "Erstes Ziel: Level abschließen");
  assert.equal(describeNextLevelGoal(level, { missions: ["flies"], medal: "Gold" }),
    "Nächstes Ziel: Schaffe das Zeitlimit");
  assert.equal(describeNextLevelGoal(level, { missions: ["flies", "speed"], medal: "Silber", bestFlies: 2 }),
    "Nächstes Ziel: alle 3 Fliegen sammeln");
  assert.equal(describeNextLevelGoal(level, { missions: ["flies", "speed"], medal: "Silber", bestFlies: 3 }),
    "Nächstes Ziel: Goldmedaille holen");
  assert.equal(describeNextLevelGoal(level, { missions: ["flies", "speed"], medal: "Gold", bestFlies: 3 }),
    "Alle Ziele dieses Levels erreicht");
});

test("campaign continuation prioritizes unfinished levels and then open missions", () => {
  assert.deepEqual(chooseCampaignLevel([{ id: "locked" }], { unlockedLevels: [] }),
    { levelId: null, reason: "unavailable" });
  const levels = [
    { id: "one", missions: [{ id: "a" }] },
    { id: "two", missions: [{ id: "b" }] },
  ];
  assert.deepEqual(chooseCampaignLevel(levels, {
    unlockedLevels: ["one", "two"],
    levelRecords: { one: { missions: ["a"] } },
  }), { levelId: "two", reason: "unfinished" });
  assert.deepEqual(chooseCampaignLevel(levels, {
    unlockedLevels: ["one", "two"],
    levelRecords: { one: { missions: ["obsolete"] }, two: { missions: ["b"] } },
  }), { levelId: "one", reason: "missions" });
  assert.equal(campaignButtonLabel("missions"), "Offene Missionen spielen");
  assert.deepEqual(chooseCampaignLevel([{ id: "one", missions: [], flies: [{}, {}] }], {
    unlockedLevels: ["one"], levelRecords: { one: { missions: [], bestFlies: 1 } },
  }), { levelId: "one", reason: "collection" });
  assert.equal(campaignButtonLabel("collection"), "Fehlende Fliegen sammeln");
  assert.deepEqual(chooseCampaignLevel([{ id: "one", missions: [], flies: [{}] }], {
    unlockedLevels: ["one"], levelRecords: { one: { missions: [], bestFlies: 1, medal: "Silber" } },
  }), { levelId: "one", reason: "gold" });
  assert.equal(campaignButtonLabel("gold"), "Nächste Goldmedaille holen");
});

test("campaign progress counts uniquely completed levels", () => {
  const progress = calculateCampaignProgress({
    levelRecords: { one: {}, three: {} },
  }, [{ id: "one" }, { id: "two" }, { id: "three" }, { id: "four" }]);
  assert.deepEqual(progress, { completedLevels: 2, totalLevels: 4, percent: 50 });
});

test("level record cards format completed progress at a glance", () => {
  assert.equal(buildLevelRecordStats(null, []), null);
  assert.deepEqual(buildLevelRecordStats({
    medal: "Silber",
    bestScore: 9876,
    bestTime: 72.3,
    bestCombo: 4,
    bestFlies: 9,
    flawlessRuns: 2,
    attempts: 7,
    missions: ["fast", "fast", "flies", "obsolete"],
  }, ["fast", "flies", "combo"].map((id) => ({ id })), 12), [
    ["Medaille", "Silber"],
    ["Highscore", 9876],
    ["Bestzeit", "01:12.3"],
    ["Beste Combo", "×4"],
    ["Beste Sammelquote", "9/12 · 75%"],
    ["Fehlerfrei", 2],
    ["Versuche", 7],
    ["Sterne", "2/3"],
  ]);
});

test("run summaries contain the result details players want to share", () => {
  assert.match(createRunSummary("Test", { elapsedSeconds: 7, playedSeconds: 12 }), /Spielzeit ohne Zeitbonus: 00:12\.0/);
  const summary = createRunSummary("Royal Flush", {
    medal: "Gold",
    score: 12345,
    elapsedSeconds: 65.4,
    fliesCollected: 12,
    totalFlies: 12,
    falls: 1,
    bestCombo: 4,
  }, [{ completed: true }, { completed: false }, { completed: true }]);
  assert.match(summary, /Dung Dash – Royal Flush/);
  assert.match(summary, /Gold-Medaille · 12345 Punkte/);
  assert.match(summary, /Zeit 01:05\.4 · Fliegen 12\/12 · Treffer 1/);
  assert.match(summary, /Beste Combo ×4 · Missionen 2\/3/);
});

test("run summaries use the modern clipboard API when available", async () => {
  let copiedText = "";
  const copied = await copyText("Ergebnis", {
    clipboard: { writeText: async (text) => { copiedText = text; } },
  });
  assert.equal(copied, true);
  assert.equal(copiedText, "Ergebnis");
});

test("clipboard fallback copies after an API denial and always removes the temporary field", async () => {
  let removed = 0;
  const field = { style: {}, setAttribute() {}, select() {}, remove() { removed++; } };
  const documentObject = {
    createElement: () => field,
    body: { append() {} },
    execCommand: (command) => command === "copy" && field.value === "Ergebnis",
  };
  const navigatorObject = { clipboard: { async writeText() { throw new Error("Denied"); } } };
  assert.equal(await copyText("Ergebnis", navigatorObject, documentObject), true);
  documentObject.execCommand = () => { throw new Error("Denied"); };
  assert.equal(await copyText("Ergebnis", navigatorObject, documentObject), false);
  assert.equal(removed, 2);
});

test("fullscreen controls expose support and the current action", () => {
  const supportedDocument = {
    documentElement: { requestFullscreen() {} },
    exitFullscreen() {},
  };
  assert.equal(supportsFullscreen(supportedDocument), true);
  assert.equal(supportsFullscreen({ documentElement: {} }), false);
  assert.equal(fullscreenButtonLabel(false), "Vollbild");
  assert.equal(fullscreenButtonLabel(true), "Vollbild verlassen");
});

test("a jump starts only while the player is grounded", () => {
  const player = new Player();
  const input = new InputController();
  player.velocity.y = 100;
  input.queueJump();
  player.update(1 / 60, input);
  assert.ok(player.velocity.y > 100);

  player.isGrounded = true;
  player.velocity.y = 0;
  input.queueJump();
  player.update(1 / 60, input);
  assert.ok(player.velocity.y < 0);
});

test("jump strength reaches the highest platform route", () => {
  const { player, platforms } = createLevel();
  const input = new InputController();
  const highestPlatform = platforms.reduce((highest, platform) =>
    platform.position.y < highest.position.y ? platform : highest
  );
  player.position.y = 720;
  player.isGrounded = true;
  input.queueJump();
  let highestPosition = player.position.y;
  for (let frame = 0; frame < 120; frame += 1) {
    player.update(1 / 120, input);
    highestPosition = Math.min(highestPosition, player.position.y);
    if (player.velocity.y >= 0) break;
  }
  assert.ok(highestPosition + player.height <= highestPlatform.position.y);
});

test("coyote time accepts a jump shortly after leaving a platform", () => {
  const player = new Player();
  const input = new InputController();
  player.isGrounded = true;
  player.update(1 / 60, input);
  player.isGrounded = false;
  input.queueJump();
  player.update(1 / 60, input);
  assert.ok(player.velocity.y < 0);
});

test("jump buffering triggers immediately after landing", () => {
  const player = new Player();
  const input = new InputController();
  input.queueJump();
  player.update(1 / 60, input);
  assert.ok(player.velocity.y >= 0);
  player.isGrounded = true;
  player.update(1 / 60, input);
  assert.ok(player.velocity.y < 0);
});

test("the player keeps the gaze direction of movement", () => {
  const player = new Player();
  const input = new InputController();
  input.right = true;
  player.update(1 / 60, input);
  assert.equal(player.lookDirection, "right");
  input.right = false;
  input.left = true;
  player.update(1 / 60, input);
  assert.equal(player.lookDirection, "left");
});

test("landing places the player exactly on a platform", () => {
  const { player, platforms } = createLevel();
  const platform = platforms[0];
  player.position.x = platform.position.x + 20;
  player.previousPosition = { x: player.position.x, y: 400 };
  player.position.y = 420;
  player.velocity.y = 200;
  resolvePlatformCollisions(player, platforms);
  assert.equal(player.position.y, platform.position.y - player.height);
  assert.equal(player.isGrounded, true);
});

test("solid platforms block fast jumps from below", () => {
  const { player } = createLevel();
  const platform = { position: { x: 500, y: 300 }, width: 200, height: 40, type: "normal", active: true };
  player.previousPosition = { x: 540, y: 370 };
  player.position = { x: 540, y: 250 };
  player.velocity.y = -1600;
  resolvePlatformCollisions(player, [platform]);
  assert.equal(player.position.y, 340);
  assert.equal(player.velocity.y, 0);
});

test("solid platforms block movement from the left and right", () => {
  const { player } = createLevel();
  const platform = { position: { x: 500, y: 450 }, width: 200, height: 40, type: "normal", active: true };

  player.previousPosition = { x: 440, y: 450 };
  player.position = { x: 510, y: 450 };
  player.velocity.x = 300;
  resolvePlatformCollisions(player, [platform]);
  assert.equal(player.position.x, 460);
  assert.equal(player.velocity.x, 0);

  player.previousPosition = { x: 720, y: 450 };
  player.position = { x: 650, y: 450 };
  player.velocity.x = -300;
  resolvePlatformCollisions(player, [platform]);
  assert.equal(player.position.x, 700);
  assert.equal(player.velocity.x, 0);
});

test("only explicitly declared one-way platforms allow jumping through", () => {
  const { player } = createLevel();
  const oneWay = { position: { x: 500, y: 300 }, width: 200, height: 40, type: "one-way", active: true };
  player.previousPosition = { x: 540, y: 370 };
  player.position = { x: 540, y: 250 };
  player.velocity.y = -1600;
  resolvePlatformCollisions(player, [oneWay]);
  assert.equal(player.position.y, 250);
  assert.equal(player.velocity.y, -1600);
  assert.equal(LEVELS.every((level) => level.platforms.every((platform) => platform[2] !== "one-way")), true);
});

test("small viewports preserve an 800-unit world height", () => {
  const viewport = calculateViewport(600, 400, 1);
  assert.equal(viewport.renderScale, 0.5);
  assert.equal(viewport.viewportHeight, 800);
});

test("checkpoints preserve their order", () => {
  const { player, checkpoints } = createLevel();
  player.position = { ...checkpoints[1].position };
  assert.equal(findReachedCheckpoint(player, checkpoints), undefined);
  checkpoints[0].claimed = true;
  assert.equal(findReachedCheckpoint(player, checkpoints), checkpoints[1]);
});

test("creating a new level resets all collectible state", () => {
  const firstLevel = createLevel();
  firstLevel.flies[0].collected = true;
  firstLevel.checkpoints[0].claimed = true;
  const restartedLevel = createLevel();
  assert.equal(restartedLevel.flies.every((fly) => !fly.collected), true);
  assert.equal(restartedLevel.checkpoints.every((checkpoint) => !checkpoint.claimed), true);
});

test("the game exposes a dedicated paused state", () => {
  assert.equal(GameState.PAUSED, "paused");
});

test("time display carries rounded seconds into the next minute", () => {
  assert.equal(formatTime(59.94), "00:59.9");
  assert.equal(formatTime(59.96), "01:00.0");
  assert.equal(formatTime(119.96), "02:00.0");
  assert.equal(formatTime(undefined), "00:00.0");
});

test("game shortcuts leave menu keys, browser shortcuts and button activation alone", () => {
  const listeners = new Map();
  const input = new InputController();
  let playing = false;
  let prevented = 0;
  input.bind({ addEventListener: (type, fn) => listeners.set(type, fn) }, [], {
    shouldHandleKeyboard: () => playing,
  });
  const press = (key, extra) => listeners.get("keydown")({ key, preventDefault: () => prevented++, ...extra });
  press("ArrowLeft");
  playing = true;
  press("w", { ctrlKey: true });
  press(" ", { target: { closest: (selector) => selector.includes("button") } });
  assert.equal(prevented, 0);
  assert.equal(input.left, false);
  assert.equal(input.hasBufferedJump, false);
  press("ArrowLeft");
  assert.equal(input.left, true);
});

test("P, Escape, R, C, F and H expose game controls without repeating", () => {
  const listeners = new Map();
  const windowObject = {
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
  };
  const input = new InputController();
  let pauseCalls = 0;
  let restartCalls = 0;
  let fullscreenCalls = 0;
  let checkpointCalls = 0;
  let focusCalls = 0;
  input.bind(windowObject, [], {
    onPause: () => pauseCalls += 1,
    onRestart: () => restartCalls += 1,
    onFullscreen: () => fullscreenCalls += 1,
    onCheckpoint: () => checkpointCalls += 1,
    onFocus: () => focusCalls += 1,
  });

  const event = (key, repeat = false) => ({
    code: key,
    key,
    preventDefault() {},
    repeat,
  });
  listeners.get("keydown")(event("p"));
  listeners.get("keydown")(event("Escape"));
  listeners.get("keydown")(event("p", true));
  listeners.get("keydown")(event("r"));
  listeners.get("keydown")(event("r", true));
  listeners.get("keydown")(event("f"));
  listeners.get("keydown")(event("f", true));
  listeners.get("keydown")(event("c"));
  listeners.get("keydown")(event("c", true));
  listeners.get("keydown")(event("h"));
  listeners.get("keydown")(event("h", true));
  assert.equal(pauseCalls, 2);
  assert.equal(restartCalls, 1);
  assert.equal(fullscreenCalls, 1);
  assert.equal(checkpointCalls, 1);
  assert.equal(focusCalls, 1);
});

test("run timer starts with the first player input and pauses without updates", () => {
  const stats = new RunStats();
  stats.update(1, false);
  assert.equal(stats.elapsedSeconds, 0);
  stats.update(0.5, true);
  stats.update(0.5, false);
  assert.equal(stats.elapsedSeconds, 1);
  assert.equal(formatTime(stats.elapsedSeconds), "00:01.0");
});

test("collecting flies builds a time-limited combo", () => {
  const stats = new RunStats();
  stats.collectFly();
  stats.update(1, true);
  stats.collectFly();
  assert.equal(stats.combo, 2);
  assert.equal(stats.bestCombo, 2);
  assert.equal(stats.flyScore, 1500);
  stats.update(5, false);
  assert.equal(stats.combo, 0);
});

test("all flies and a fast clean run earn gold and a larger score", () => {
  const perfect = { elapsedSeconds: 60, fliesCollected: 20, totalFlies: 20, falls: 0 };
  const partial = { elapsedSeconds: 120, fliesCollected: 10, totalFlies: 20, falls: 1 };
  assert.equal(calculateMedal(perfect), "Gold");
  assert.ok(calculateFinalScore(perfect) > calculateFinalScore(partial));
});

test("progress store keeps personal records", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const store = new ProgressStore(storage, () => Date.UTC(2026, 10, 7, 12, 30));
  store.record({ score: 1000, elapsedSeconds: 90, fliesCollected: 10, falls: 2, bestCombo: 2, medal: "Bronze" });
  const progress = store.record({ score: 1500, elapsedSeconds: 80, fliesCollected: 20, falls: 1, bestCombo: 4, medal: "Gold" });
  assert.equal(progress.bestScore, 1500);
  assert.equal(progress.totalScore, 2500);
  assert.equal(progress.bestTime, 80);
  assert.equal(progress.totalRuns, 2);
  assert.equal(progress.totalFlies, 30);
  assert.equal(progress.totalPlayTime, 170);
  assert.equal(progress.totalFalls, 3);
  assert.equal(progress.bestCombo, 4);
  assert.equal(progress.levelRecords["bathroom-run"].bestCombo, 4);
  assert.equal(progress.levelRecords["bathroom-run"].attempts, 2);
  assert.equal(progress.flawlessRuns, 0);
  const flawless = store.record({
    score: 900, elapsedSeconds: 70, fliesCollected: 5, falls: 0, bestCombo: 2, medal: "Silber",
  });
  assert.equal(flawless.flawlessRuns, 1);
  assert.equal(flawless.levelRecords["bathroom-run"].flawlessRuns, 1);
  assert.equal(flawless.recentRuns.length, 3);
  assert.equal(flawless.scoreRecords, 2);
  assert.equal(flawless.timeRecords, 3);
  assert.deepEqual(flawless.recentRuns[0], {
    completedAt: "2026-11-07T12:30:00.000Z",
    levelId: "bathroom-run",
    score: 900,
    elapsedSeconds: 70,
    medal: "Silber",
    fliesCollected: 5,
    totalFlies: 0,
    falls: 0,
    perfect: false,
    recordFlags: { score: false, time: true },
    daily: false,
    dailyRecordFlags: { score: false, time: false },
  });
  assert.deepEqual(progress.recordFlags, { levelScore: true, levelTime: true, dailyScore: false, dailyTime: false });
});

test("slower lower-scoring runs do not claim new level records", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const store = new ProgressStore(storage);
  const base = { fliesCollected: 1, medal: "Bronze", bestCombo: 1, falls: 0 };
  store.record({ ...base, score: 2000, elapsedSeconds: 40 });
  const result = store.record({ ...base, score: 1000, elapsedSeconds: 50 });
  assert.deepEqual(result.recordFlags, { levelScore: false, levelTime: false, dailyScore: false, dailyTime: false });
});

test("progress can be cleared back to a fresh campaign", () => {
  const values = new Map([["dung-dash-progress-v1", JSON.stringify({ totalRuns: 5 })]]);
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    removeItem: (key) => values.delete(key),
  };
  const store = new ProgressStore(storage);
  assert.equal(store.load().totalRuns, 5);
  const cleared = store.clear();
  assert.equal(cleared.totalRuns, 0);
  assert.deepEqual(cleared.unlockedLevels, ["bathroom-run"]);
  assert.equal(values.size, 0);
});

test("the last unlocked level selection persists between sessions", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const store = new ProgressStore(storage);
  store.record(
    { score: 1000, elapsedSeconds: 50, fliesCollected: 1, medal: "Bronze", bestCombo: 1, falls: 0 },
    "bathroom-run",
    "sewer-shortcut"
  );
  store.selectLevel("sewer-shortcut");
  assert.equal(new ProgressStore(storage).load().selectedLevelId, "sewer-shortcut");
  store.selectLevel("pipe-dream");
  assert.equal(store.load().selectedLevelId, "sewer-shortcut");
});

test("saved career totals remain finite and numeric", () => {
  const counters = normalizeProgress({ bestCombo: "Infinity", currentPerfectStreak: "3.8", bestPerfectStreak: true });
  assert.deepEqual([counters.bestCombo, counters.currentPerfectStreak, counters.bestPerfectStreak], [0, 3, 3]);
  const progress = normalizeProgress({ totalRuns: "7.5", totalPlayTime: "8.5", totalScore: "Infinity", bestScore: "20" });
  assert.deepEqual([progress.totalRuns, progress.totalPlayTime, progress.totalScore, progress.bestScore], [7, 8.5, 0, 20]);
});

test("medal and special fly counts reject nonnumeric data", () => {
  const progress = normalizeProgress({ medals: { Gold: true }, specialFlies: { time: "2.5", gold: "Infinity" } });
  assert.equal(progress.medals.Gold, 0);
  assert.deepEqual(progress.specialFlies, { gold: 0, time: 2 });
});

test("daily records recover from invalid imported counters", () => {
  const progress = normalizeProgress({ bestDailyScore: "Infinity", dailyCompletions: true, dailyScoreRecords: "2" });
  assert.deepEqual([progress.bestDailyScore, progress.dailyCompletions, progress.dailyScoreRecords], [0, 0, 2]);
});

test("imported day streaks stay finite and preserve a valid current streak", () => {
  const progress = normalizeProgress({ currentActivityStreak: "4", bestActivityStreak: "Infinity", currentDailyStreak: "3.8" });
  assert.deepEqual([progress.bestActivityStreak, progress.currentDailyStreak, progress.bestDailyStreak], [4, 3, 3]);
});

test("saved per-level counters stay numeric when a new run is recorded", () => {
  const progress = normalizeProgress({ levelRecords: { "bathroom-run": { attempts: "3", bestScore: "4200", bestCombo: "4" } } });
  const record = progress.levelRecords["bathroom-run"];
  assert.deepEqual([record.attempts, record.bestScore, record.bestCombo], [3, 4200, 4]);
});

test("saved split lists keep only usable checkpoint records", () => {
  const progress = normalizeProgress({ levelRecords: { "bathroom-run": { bestSplits: [
    null, { order: 0, elapsedSeconds: 9 }, { order: 1, elapsedSeconds: "12.5" },
  ] } } });
  assert.deepEqual(progress.levelRecords["bathroom-run"].bestSplits, [{ order: 1, elapsedSeconds: 12.5 }]);
});

test("run history normalizes malformed score and collection values", () => {
  const recovered = normalizeProgress({ recentRuns: [
    { levelId: "bathroom-run", elapsedSeconds: "invalid" },
    { levelId: "bathroom-run", elapsedSeconds: "0" },
  ] });
  assert.deepEqual(recovered.recentRuns.map(({ elapsedSeconds }) => elapsedSeconds), [null, 0]);
  const [run] = normalizeProgress({ recentRuns: [{ levelId: "bathroom-run", score: "900", fliesCollected: "3", falls: {} }] }).recentRuns;
  assert.deepEqual([run.score, run.fliesCollected, run.falls], [900, 3, 0]);
});

test("history labels require recognized medals and boolean flags", () => {
  const [run] = normalizeProgress({ recentRuns: [{ levelId: "bathroom-run", medal: "Other", daily: "false", perfect: true }] }).recentRuns;
  assert.deepEqual([run.medal, run.daily, run.perfect], [null, false, true]);
});

test("malformed progress is normalized without leaking unknown ids", () => {
  const recovered = normalizeProgress({ achievements: {}, unlockedLevels: "unknown", totalRuns: 7 });
  assert.equal(recovered.totalRuns, 7);
  assert.deepEqual(recovered.achievements, []);
  assert.deepEqual(recovered.unlockedLevels, ["bathroom-run"]);
  const records = normalizeProgress({ levelRecords: {
    "bathroom-run": { missions: ["fast", "fast", null] },
    "sewer-shortcut": [],
  } }).levelRecords;
  assert.deepEqual(records["bathroom-run"].missions, ["fast"]);
  assert.equal(records["sewer-shortcut"], undefined);
  const times = normalizeProgress({ bestTime: "42.5", bestDailyTime: "invalid",
    levelRecords: { "bathroom-run": { bestTime: -1 } } });
  assert.equal(times.bestTime, 42.5);
  assert.equal(times.bestDailyTime, null);
  assert.equal(times.levelRecords["bathroom-run"].bestTime, null);
  const dates = normalizeProgress({ lastActiveDate: "unknown", lastDailyDate: "2026-02-30", lastPerfectDailyDate: "2024-02-29" });
  assert.equal(dates.lastActiveDate, null);
  assert.equal(dates.lastDailyDate, null);
  assert.equal(dates.lastPerfectDailyDate, "2024-02-29");
  const progress = normalizeProgress({
    unlockedLevels: ["unknown", "sewer-shortcut"],
    selectedLevelId: "unknown",
    achievements: ["first-flush", "fake-achievement", "first-flush"],
    medals: { Bronze: -2, Gold: "3" },
    levelRecords: { unknown: { bestScore: 99 }, "bathroom-run": { bestScore: 10 } },
  });
  assert.deepEqual(progress.unlockedLevels, ["bathroom-run", "sewer-shortcut"]);
  assert.equal(progress.selectedLevelId, "bathroom-run");
  assert.deepEqual(progress.achievements, ["first-flush"]);
  assert.deepEqual(progress.medals, { Bronze: 0, Silber: 0, Gold: 3 });
  assert.deepEqual(Object.keys(progress.levelRecords), ["bathroom-run"]);
});

test("career progress counts unique mission stars", () => {
  const progress = { levelRecords: {
    first: { missions: ["a", "b", "b", "obsolete"] },
    second: { missions: ["c"] },
  } };
  assert.equal(countCompletedMissions(progress, [
    { id: "first", missions: [{ id: "a" }, { id: "b" }] },
    { id: "second", missions: [{ id: "c" }] },
  ]), 3);
});

test("checkpoint splits track total and section times", () => {
  const stats = new RunStats();
  stats.started = true;
  stats.update(12.5, false);
  assert.deepEqual(stats.recordCheckpoint(1), { order: 1, elapsedSeconds: 12.5, sectionSeconds: 12.5 });
  stats.update(7.5, false);
  assert.deepEqual(stats.recordCheckpoint(2), { order: 2, elapsedSeconds: 20, sectionSeconds: 7.5 });
});

test("time flies improve the result without reducing accumulated career playtime", () => {
  const stats = new RunStats();
  stats.update(12, true);
  stats.collectFly("time");
  const result = stats.finish(2);
  assert.equal(result.elapsedSeconds, 7);
  assert.equal(result.playedSeconds, 12);
  assert.equal(new ProgressStore(null).record(result).totalPlayTime, 12);
});

test("checkpoint sections keep their actual duration even if the score clock goes backwards", () => {
  const stats = new RunStats();
  stats.update(10, true);
  stats.recordCheckpoint(1);
  stats.update(2, false);
  stats.collectFly("time");
  assert.deepEqual(stats.recordCheckpoint(2), { order: 2, elapsedSeconds: 7, sectionSeconds: 2 });
});

test("checkpoint comparisons format gains and losses against a personal best", () => {
  assert.equal(formatTimeDelta(-1.2), "−00:01.2");
  assert.equal(formatTimeDelta(2.5), "+00:02.5");
});

test("checkpoint splits are included in a finished run", () => {
  const stats = new RunStats();
  stats.started = true;
  stats.update(10, false);
  stats.recordCheckpoint(1);
  assert.deepEqual(stats.finish(1).checkpointSplits, [
    { order: 1, elapsedSeconds: 10, sectionSeconds: 10 },
  ]);
});

test("WASD mirrors arrow-key movement and jumping", () => {
  const listeners = new Map();
  const windowObject = { addEventListener: (type, listener) => listeners.set(type, listener) };
  const input = new InputController();
  input.bind(windowObject);
  const event = (key) => ({ key, code: `Key${key.toUpperCase()}`, repeat: false, preventDefault() {} });
  listeners.get("keydown")(event("a"));
  listeners.get("keydown")(event("d"));
  listeners.get("keydown")(event("w"));
  assert.equal(input.left, true);
  assert.equal(input.right, true);
  assert.equal(input.hasBufferedJump, true);
  listeners.get("keyup")(event("a"));
  listeners.get("keyup")(event("d"));
  assert.equal(input.left, false);
  assert.equal(input.right, false);
});

test("touch controls expose their pressed state", () => {
  const windowObject = { addEventListener() {} };
  const listeners = new Map();
  const attributes = new Map();
  const button = {
    dataset: { control: "left" },
    addEventListener: (type, listener) => listeners.set(type, listener),
    setAttribute: (name, value) => attributes.set(name, value),
    setPointerCapture() {},
  };
  const input = new InputController();
  input.bind(windowObject, [button]);
  const event = { pointerId: 1, preventDefault() {} };
  listeners.get("pointerdown")(event);
  assert.equal(input.left, true);
  assert.equal(attributes.get("aria-pressed"), "true");
  listeners.get("pointerup")(event);
  assert.equal(input.left, false);
  assert.equal(attributes.get("aria-pressed"), "false");
  const second = { ...event, pointerId: 2 };
  listeners.get("pointerdown")(event);
  listeners.get("pointerdown")(second);
  listeners.get("pointercancel")(event);
  assert.equal(input.left, true);
  assert.equal(attributes.get("aria-pressed"), "true");
  listeners.get("lostpointercapture")(second);
  assert.equal(input.left, false);
  listeners.get("pointerdown")(event);
  input.reset();
  assert.equal(attributes.get("aria-pressed"), "false");
});

test("releasing one movement key keeps its held alias active", () => {
  const listeners = new Map();
  const input = new InputController();
  input.bind({ addEventListener: (type, fn) => listeners.set(type, fn) });
  const event = (key) => ({ key, preventDefault() {} });
  listeners.get("keydown")(event("a"));
  listeners.get("keydown")(event("ArrowLeft"));
  listeners.get("keyup")(event("a"));
  assert.equal(input.left, true);
  listeners.get("keyup")(event("ArrowLeft"));
  assert.equal(input.left, false);
});

test("a running game pauses when its browser tab becomes hidden", () => {
  assert.equal(shouldPauseWhenHidden(GameState.PLAYING, true), true);
  assert.equal(shouldPauseWhenHidden(GameState.PAUSED, true), false);
  assert.equal(shouldPauseWhenHidden(GameState.PLAYING, false), false);
});

test("existing completions unlock newly appended campaign levels", () => {
  const saved = {
    unlockedLevels: ["bathroom-run", "sewer-shortcut", "festival-flush", "royal-flush"],
    levelRecords: { "royal-flush": { bestScore: 15000, bestTime: 120, medal: "Gold" } },
  };
  const storage = { getItem: () => JSON.stringify(saved) };
  assert.ok(new ProgressStore(storage).load().unlockedLevels.includes("porcelain-panic"));
});

test("score breakdown explains every part of the final total", () => {
  const breakdown = calculateScoreBreakdown({
    elapsedSeconds: 50,
    fliesCollected: 10,
    totalFlies: 10,
    falls: 2,
    flyScore: 9000,
  });
  assert.deepEqual(breakdown, {
    flyScore: 9000,
    timeBonus: 4000,
    collectionBonus: 3000,
    completionBonus: 2000,
    fallPenalty: 500,
    total: 17500,
  });
});

test("finished run exposes the same score and breakdown total", () => {
  const stats = new RunStats();
  stats.elapsedSeconds = 80;
  stats.collectFly("gold");
  stats.registerFall();
  const result = stats.finish(5);
  assert.equal(result.score, result.breakdown.total);
  assert.equal(result.breakdown.flyScore, stats.flyScore);
  assert.equal(result.breakdown.fallPenalty, 250);
});

test("wide backgrounds cover the viewport with one image", () => {
  const cover = calculateCoverRect(1774, 887, 1920, 1017);
  assert.ok(cover.width >= 1920);
  assert.ok(cover.height >= 1017);
  assert.equal(cover.x, 0);
  assert.equal(cover.y, 0);
});

test("portrait backgrounds pan vertically without tiling", () => {
  const top = calculateCoverRect(1024, 1536, 1000, 800, 0, 0);
  const bottom = calculateCoverRect(1024, 1536, 1000, 800, 0, 1);
  assert.equal(top.y, 0);
  assert.equal(bottom.y, -(bottom.height - 800));
  assert.equal(top.width, 1000);
});

test("achievements unlock from run and career progress", () => {
  const achievements = findNewAchievements(
    { totalRuns: 1, totalFlies: 50, achievements: [] },
    { bestCombo: 4, medal: "Gold", elapsedSeconds: 55, falls: 0 }
  );
  assert.deepEqual(
    achievements.map(({ id }) => id),
    ["first-flush", "fly-hunter", "combo-master", "golden-pile", "speed-runner", "sure-footed"]
  );
});

test("finishing every level unlocks the campaign achievement", () => {
  const levelRecords = Object.fromEntries(LEVELS.map(({ id }) => [id, { bestScore: 1 }]));
  const achievements = findNewAchievements(
    { totalRuns: LEVELS.length, totalFlies: 0, achievements: [], levelRecords },
    { bestCombo: 0, medal: "Bronze", elapsedSeconds: 999, falls: 1 }
  );
  assert.ok(achievements.some(({ id }) => id === "campaign-complete"));
});

test("career milestones unlock long-term achievements", () => {
  const levelRecords = Object.fromEntries(LEVELS.map((level) => [
    level.id,
    { missions: level.missions.map(({ id }) => id) },
  ]));
  const achievements = findNewAchievements({
    totalRuns: 10,
    totalFlies: 0,
    totalPlayTime: 1800,
    flawlessRuns: 5,
    achievements: [],
    levelRecords,
  }, { bestCombo: 0, medal: "Bronze", elapsedSeconds: 999, falls: 1 });
  const ids = achievements.map(({ id }) => id);
  assert.ok(ids.includes("long-haul"));
  assert.ok(ids.includes("spotless-five"));
  assert.ok(ids.includes("all-stars"));
  assert.equal(achievementProgressText("long-haul", { totalPlayTime: 900 }), "15/30 Minuten");
});

test("locked achievements expose useful progress text", () => {
  const progress = {
    totalRuns: 0,
    totalFlies: 23,
    medals: { Gold: 0 },
    levelRecords: { first: { bestTime: 72 }, second: { bestTime: 90 } },
  };
  assert.equal(achievementProgressText("fly-hunter", progress), "23/50 Fliegen");
  assert.equal(achievementProgressText("speed-runner", progress), "0/1 unter 60 Sekunden");
  assert.equal(achievementProgressText("campaign-complete", progress), "2/6 Level");
});

test("mastery achievements reward perfect and fully mastered runs", () => {
  const level = LEVELS[0];
  const progress = {
    perfectRuns: 1,
    achievements: [],
    levelRecords: {
      [level.id]: { medal: "Gold", bestFlies: level.flies.length, missions: level.missions.map(({ id }) => id) },
    },
  };
  const ids = findNewAchievements(progress, { bestCombo: 0, medal: "Bronze", elapsedSeconds: 999, falls: 1 })
    .map(({ id }) => id);
  assert.ok(ids.includes("perfect-pile"));
  assert.ok(ids.includes("master-one"));
});

test("a three-run perfect streak unlocks its own achievement", () => {
  const ids = findNewAchievements({ bestPerfectStreak: 3, achievements: [] }, {
    bestCombo: 0, medal: "Bronze", elapsedSeconds: 999, falls: 1,
  }).map(({ id }) => id);
  assert.ok(ids.includes("perfect-three"));
  assert.equal(achievementProgressText("perfect-three", { bestPerfectStreak: 2 }), "2/3 perfekte Läufe in Folge");
});

test("ten score and time improvements unlock the record achievement", () => {
  const ids = findNewAchievements({ scoreRecords: 6, timeRecords: 4, achievements: [] }, {
    bestCombo: 0, medal: "Bronze", elapsedSeconds: 999, falls: 1,
  }).map(({ id }) => id);
  assert.ok(ids.includes("record-chaser"));
  assert.equal(achievementProgressText("record-chaser", { scoreRecords: 3, timeRecords: 2 }),
    "5/10 persönliche Rekorde");
});

test("seven distinct play days unlock the regular achievement", () => {
  const ids = findNewAchievements({ activeDays: 7, achievements: [] }, {
    bestCombo: 0, medal: "Bronze", elapsedSeconds: 999, falls: 1,
  }).map(({ id }) => id);
  assert.ok(ids.includes("week-regular"));
  assert.equal(achievementProgressText("week-regular", { activeDays: 4 }), "4/7 aktive Tage");
});

test("a five-day activity streak unlocks its milestone", () => {
  const ids = findNewAchievements({ bestActivityStreak: 5, achievements: [] }, {
    bestCombo: 0, medal: "Bronze", elapsedSeconds: 999, falls: 1,
  }).map(({ id }) => id);
  assert.ok(ids.includes("five-day-streak"));
  assert.equal(achievementProgressText("five-day-streak", { bestActivityStreak: 3 }), "3/5 Tage in Folge");
});

test("five daily completions unlock the daily challenge achievement", () => {
  const ids = findNewAchievements({ dailyCompletions: 5, achievements: [] }, {
    bestCombo: 0, medal: "Bronze", elapsedSeconds: 999, falls: 1,
  }).map(({ id }) => id);
  assert.ok(ids.includes("daily-five"));
  assert.equal(achievementProgressText("daily-five", { dailyCompletions: 3 }), "3/5 Tageslevel");
});

test("three perfect daily levels unlock their achievement", () => {
  const ids = findNewAchievements({ perfectDailyCompletions: 3, achievements: [] }, {
    bestCombo: 0, medal: "Bronze", elapsedSeconds: 999, falls: 1,
  }).map(({ id }) => id);
  assert.ok(ids.includes("daily-perfect-three"));
  assert.equal(achievementProgressText("daily-perfect-three", { perfectDailyCompletions: 2 }),
    "2/3 perfekte Tageslevel");
});

test("ten daily record improvements unlock the daily record achievement", () => {
  const ids = findNewAchievements({ dailyScoreRecords: 6, dailyTimeRecords: 4, achievements: [] }, {
    bestCombo: 0, medal: "Bronze", elapsedSeconds: 999, falls: 1,
  }).map(({ id }) => id);
  assert.ok(ids.includes("daily-record-ten"));
  assert.equal(achievementProgressText("daily-record-ten", { dailyScoreRecords: 3, dailyTimeRecords: 2 }),
    "5/10 Tageslevel-Rekorde");
});

test("five consecutive daily completions unlock their streak achievement", () => {
  const ids = findNewAchievements({ bestDailyStreak: 5, achievements: [] }, {
    bestCombo: 0, medal: "Bronze", elapsedSeconds: 999, falls: 1,
  }).map(({ id }) => id);
  assert.ok(ids.includes("daily-streak-five"));
  assert.equal(achievementProgressText("daily-streak-five", { bestDailyStreak: 3 }),
    "3/5 Tageslevel in Folge");
});

test("progress store persists achievements only once", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const store = new ProgressStore(storage);
  const result = { score: 5000, elapsedSeconds: 55, fliesCollected: 20, medal: "Gold", bestCombo: 4, falls: 0 };
  const first = store.record(result);
  const second = store.record(result);
  assert.ok(first.newAchievements.length > 0);
  assert.equal(second.newAchievements.length, 0);
  assert.deepEqual(second.achievements, first.achievements);
});

test("run history can be cleared without deleting career progress", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const store = new ProgressStore(storage);
  store.replace({ totalRuns: 4, bestScore: 12000, recentRuns: [{
    levelId: "bathroom-run", score: 12000, elapsedSeconds: 60, fliesCollected: 20, falls: 0,
  }] });
  const cleared = store.clearRecentRuns();
  assert.deepEqual(cleared.recentRuns, []);
  assert.equal(cleared.totalRuns, 4);
  assert.equal(cleared.bestScore, 12000);
});

test("reduced motion preference persists without changing career data", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const store = new ProgressStore(storage);
  store.replace({ totalRuns: 3 });
  const updated = store.setReducedMotion(true);
  assert.equal(updated.preferences.reducedMotion, true);
  assert.equal(updated.totalRuns, 3);
  assert.equal(store.load().preferences.reducedMotion, true);
});

test("high contrast preference persists independently from reduced motion", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const store = new ProgressStore(storage);
  store.setReducedMotion(true);
  const updated = store.setHighContrast(true);
  assert.deepEqual(updated.preferences, { reducedMotion: true, highContrast: true, largeHud: false, focusMode: false });
});

test("large HUD preference persists with other accessibility settings", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const store = new ProgressStore(storage);
  store.setHighContrast(true);
  const updated = store.setLargeHud(true);
  assert.equal(updated.preferences.highContrast, true);
  assert.equal(updated.preferences.largeHud, true);
});

test("level missions evaluate time, collection, combo and score goals", () => {
  const missions = [
    { id: "fast", type: "time", target: 60 },
    { id: "flies", type: "flies", target: 10 },
    { id: "combo", type: "combo", target: 4 },
    { id: "score", type: "score", target: 12000 },
  ];
  const result = { elapsedSeconds: 59, fliesCollected: 9, bestCombo: 4, score: 12500 };
  assert.deepEqual(completedMissionIds(missions, result), ["fast", "combo", "score"]);
  assert.equal(evaluateMissions(missions, result)[1].completed, false);
});

test("live mission progress formats every supported goal", () => {
  const stats = { fliesCollected: 7, elapsedSeconds: 42.5, bestCombo: 3, flyScore: 8500 };
  assert.equal(formatMissionProgress({ type: "flies", target: 10 }, stats), "7/10 Fliegen");
  assert.equal(formatMissionProgress({ type: "time", target: 75 }, stats), "00:42.5/01:15.0");
  assert.equal(formatMissionProgress({ type: "combo", target: 4 }, stats), "×3/×4");
  assert.equal(formatMissionProgress({ type: "score", target: 12000 }, stats), "8500/12000 Punkte");
  assert.equal(formatMissionProgress({ type: "score", target: 12000 }, stats, 12500), "12500/12000 Punkte");
  assert.equal(getMissionProgressState({ type: "score", target: 12000 }, stats, 12500), "complete");
});

test("live missions distinguish completed goals and missed time limits", () => {
  const stats = { fliesCollected: 10, elapsedSeconds: 76, bestCombo: 3, flyScore: 8500 };
  assert.equal(getMissionProgressState({ type: "flies", target: 10 }, stats), "complete");
  assert.equal(getMissionProgressState({ type: "combo", target: 4 }, stats), "active");
  assert.equal(getMissionProgressState({ type: "time", target: 75 }, stats), "failed");
});

test("completed level missions accumulate without duplicates", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const store = new ProgressStore(storage);
  const result = { score: 5000, elapsedSeconds: 80, fliesCollected: 10, medal: "Silber", bestCombo: 2, falls: 0 };
  store.record(result, "bathroom-run", null, ["collector"]);
  const progress = store.record(result, "bathroom-run", null, ["collector", "speed"]);
  assert.deepEqual(progress.levelRecords["bathroom-run"].missions, ["collector", "speed"]);
});

test("level definitions create independent data-driven levels", () => {
  const first = createLevel(LEVELS[0].id);
  const second = createLevel(LEVELS[1].id);
  assert.equal(first.id, "bathroom-run");
  assert.equal(second.id, "sewer-shortcut");
  assert.notEqual(first.width, second.width);
  assert.equal(second.player.worldWidth, second.width);
  assert.ok(second.platforms.some((platform) => platform.type === "bounce"));
  assert.ok(second.platforms.some((platform) => platform.type === "fragile"));
});

test("every level has its own complete visual theme", () => {
  const backgrounds = new Set(LEVELS.map((level) => level.theme.background));
  const atlases = new Set(LEVELS.map((level) => level.theme.atlas));
  assert.equal(backgrounds.size, LEVELS.length);
  assert.equal(atlases.size, LEVELS.length);
  LEVELS.forEach((level) => {
    assert.equal(level.theme.platformCrop.length, 4);
    assert.equal(level.theme.toiletCrop.length, 4);
    assert.ok(level.theme.platformCrop.every(Number.isFinite));
    assert.ok(level.theme.toiletCrop.every(Number.isFinite));
  });
});

test("the campaign ends with two substantial expert levels", () => {
  const expertLevels = LEVELS.slice(-2);
  assert.deepEqual(expertLevels.map(({ id }) => id), ["porcelain-panic", "pipe-dream"]);
  assert.equal(expertLevels.every((level) => level.platforms.length >= 16), true);
  assert.equal(expertLevels.every((level) => level.hazards.length >= 6), true);
  assert.equal(expertLevels[1].mode, "vertical");
  assert.ok(expertLevels[1].height > 4000);
  const finalPlatforms = expertLevels[1].platforms.slice(-3);
  assert.ok(finalPlatforms[1][1] - finalPlatforms[2][1] <= 100);
  assert.equal(finalPlatforms.every((platform) => platform[2] === undefined), true);
});

test("level height must leave room above the ground", () => {
  assert.throws(() => validateLevelDefinitions([{ ...LEVELS[0], height: 40 }]), /Kein Spielraum/);
});

test("level name must be readable when supplied", () => {
  assert.throws(() => validateLevelDefinitions([{ ...LEVELS[0], name: " " }]), /Levelname/);
});

test("level description must be readable when supplied", () => {
  assert.throws(() => validateLevelDefinitions([{ ...LEVELS[0], description: " " }]), /Levelbeschreibung/);
});

test("campaign validation detects sparse level entries", () => {
  assert.throws(() => validateLevelDefinitions(Array(1)), /Ungültige Leveldefinition/);
});

test("level object lists reject sparse entries", () => {
  assert.throws(() => validateLevelDefinitions([{ ...LEVELS[0], flies: Array(1) }]), /Objektliste/);
});

test("mission labels must be readable when supplied", () => {
  const level = LEVELS[0];
  const missions = [{ ...level.missions[0], label: "" }, ...level.missions.slice(1)];
  assert.throws(() => validateLevelDefinitions([{ ...level, missions }]), /Missionsbeschreibung/);
});

test("mission arrays cannot hide empty slots", () => {
  const level = LEVELS[0];
  const missions = level.missions.slice(0, 2);
  missions.length = 3;
  assert.throws(() => validateLevelDefinitions([{ ...level, missions }]), /Ungültige Missionen/);
});

test("count-based mission targets use whole numbers", () => {
  const level = LEVELS[0];
  const missions = [{ ...level.missions[0], type: "flies", target: 3.5 }, ...level.missions.slice(1)];
  assert.throws(() => validateLevelDefinitions([{ ...level, missions }]), /Ungültige Missionen/);
});

test("atlas crops require positive dimensions and nonnegative offsets", () => {
  const level = LEVELS[0];
  for (const platformCrop of [[0, 0, 0, 20], [-1, 0, 20, 20], [0, 0, 20]]) {
    assert.throws(() => validateLevelDefinitions([{ ...level, theme: { ...level.theme, platformCrop } }]), /Grafikausschnitt/);
  }
});

test("one-way platforms have their own preview entry", () => {
  assert.deepEqual(buildPlatformBreakdown([[0, 0, "one-way"]]),
    [{ type: "one-way", count: 1, label: "Einweg", effect: "von unten durchspringbar" }]);
});

test("fly previews ignore unrecognized types", () => {
  assert.equal(buildFlyBreakdown([[0, 0, "constructor"], [0, 0, "gold"]])
    .reduce((sum, entry) => sum + entry.count, 0), 1);
});

test("level dimensions must be finite numbers", () => {
  for (const width of [Infinity, "800", 0]) {
    assert.throws(() => validateLevelDefinitions([{ ...LEVELS[0], width }]), /Ungültige Levelgröße/);
  }
});

test("level IDs must be nonempty strings", () => {
  assert.throws(() => validateLevelDefinitions([{ ...LEVELS[0], id: " " }]), /Level-ID/);
  assert.throws(() => validateLevelDefinitions([{ ...LEVELS[0], id: 1 }]), /Level-ID/);
});

test("mission identifiers and targets must be usable", () => {
  const level = LEVELS[0];
  for (const change of [{ id: "" }, { target: Infinity }, { target: "5" }]) {
    const missions = [{ ...level.missions[0], ...change }, ...level.missions.slice(1)];
    assert.throws(() => validateLevelDefinitions([{ ...level, missions }]), /Ungültige Missionen/);
  }
});

test("each level must provide a finish checkpoint", () => {
  assert.throws(() => validateLevelDefinitions([{ ...LEVELS[0], checkpoints: [] }]), /Ziel-Checkpoint/);
});

test("unknown collectible and hazard types fail validation", () => {
  const level = LEVELS[0];
  assert.throws(() => validateLevelDefinitions([{ ...level, flies: [[10, 10, "mystery"]] }]), /Fliegentyp/);
  assert.throws(() => validateLevelDefinitions([{ ...level, hazards: [[10, 10, "mystery"]] }]), /Gefahrentyp/);
});

test("level direction accepts only supported modes", () => {
  assert.throws(() => validateLevelDefinitions([{ ...LEVELS[0], mode: "sideways" }]), /Levelrichtung/);
  assert.doesNotThrow(() => validateLevelDefinitions([{ ...LEVELS[0], mode: "horizontal" }]));
});

test("Require a nonempty campaign", () => {
  assert.throws(() => validateLevelDefinitions([]), /mindestens ein Level/);
});

test("Report missing level objects explicitly", () => {
  assert.throws(() => validateLevelDefinitions([null]), /Ungültige Leveldefinition/);
});

test("Identify missing spawn coordinates", () => {
  assert.throws(() => validateLevelDefinitions([{ ...LEVELS[0], spawn: null }]), /Spawnpunkt.*bathroom-run/);
});

test("Validate blockade coordinates", () => {
  assert.doesNotThrow(() => validateLevelDefinitions([{ ...LEVELS[0], blockades: [[10, -10]] }]));
  assert.doesNotThrow(() => validateLevelDefinitions([{ ...LEVELS[0], blockades: [[-1, 200], [10, -199.5]] }]));
  assert.throws(() => validateLevelDefinitions([{ ...LEVELS[0], blockades: [[-40, 200]] }]), /Hindernis liegt außerhalb/);
  assert.throws(() => validateLevelDefinitions([{ ...LEVELS[0], blockades: [[LEVELS[0].width, 200]] }]), /Hindernis liegt außerhalb/);
});

test("Require usable theme asset names", () => {
  assert.throws(() => validateLevelDefinitions([{ ...LEVELS[0], theme: { background: " ", atlas: "atlas" } }]), /Unvollständiges Levelthema/);
});

test("Validate level object lists and coordinate tuples", () => {
  assert.throws(() => validateLevelDefinitions([{ ...LEVELS[0], platforms: [null] }]), /Objektliste \(platforms\)/);
});

test("Reject malformed platform and hazard options", () => {
  assert.throws(() => validateLevelDefinitions([{ ...LEVELS[0], platforms: [[10, 10, "normal", null]] }]), /Optionen für Plattform/);
});

test("Validate moving platform range and speed", () => {
  assert.throws(() => validateLevelDefinitions([{ ...LEVELS[0], platforms: [[10, 10, "moving-x", { speed: 0 }]] }]), /Bewegungsparameter/);
});

test("Validate timed platform cycles", () => {
  assert.throws(() => validateLevelDefinitions([{ ...LEVELS[0], platforms: [[10, 10, "timed", { activeDuration: 0 }]] }]), /Ungültiger Plattform-Zeitzyklus/);
});

test("Validate fragile platform recovery times", () => {
  assert.throws(() => validateLevelDefinitions([{ ...LEVELS[0], platforms: [[10, 10, "fragile", { respawnDuration: -1 }]] }]), /Ungültige Bruchplattform-Zeiten/);
});

test("Validate conveyor speed and direction settings", () => {
  assert.throws(() => validateLevelDefinitions([{ ...LEVELS[0], platforms: [[10, 10, "conveyor-right", { surfaceSpeed: -10 }]] }]), /Ungültige Förderband-Geschwindigkeit/);
});

test("Validate hazard dimensions and water timing", () => {
  assert.throws(() => validateLevelDefinitions([{ ...LEVELS[0], hazards: [[10, 10, "water", { width: Infinity }]] }]), /Ungültige Gefahrenparameter/);
});

test("invalid level data fails fast with a useful error", () => {
  const invalid = [{
    id: "broken", width: 800, difficulty: 1, spawn: { x: 0, y: 0 }, theme: { background: "bg", atlas: "atlas" },
    missions: [
      { id: "a", type: "time", target: 1 }, { id: "b", type: "flies", target: 1 },
      { id: "c", type: "score", target: 1 },
    ],
    platforms: [[0, 0, "mystery"]], flies: [], checkpoints: [[0, 0, 1]], hazards: [],
  }];
  assert.throws(() => validateLevelDefinitions(invalid), /Unbekannter Plattformtyp/);
});

test("level validation rejects gameplay objects outside the world", () => {
  const invalid = [{
    id: "outside", width: 800, height: 800, difficulty: 1, spawn: { x: 10, y: 700 },
    theme: { background: "bg", atlas: "atlas" },
    missions: [
      { id: "a", type: "time", target: 1 }, { id: "b", type: "flies", target: 1 },
      { id: "c", type: "score", target: 1 },
    ],
    platforms: [[900, 400]], flies: [], checkpoints: [[700, 700, 1]], hazards: [],
  }];
  assert.throws(() => validateLevelDefinitions(invalid), /Plattform liegt außerhalb/);
});

test("every level defines three unique missions", () => {
  LEVELS.forEach((level) => {
    assert.equal(level.missions.length, 3);
    assert.equal(new Set(level.missions.map(({ id }) => id)).size, 3);
  });
});

test("every level exposes a valid readable difficulty", () => {
  assert.equal(formatDifficulty(6), "Unbekannt");
  assert.equal(formatDifficulty(1.5), "Unbekannt");
  assert.equal(LEVELS.every(({ difficulty }) => difficulty >= 1 && difficulty <= 5), true);
  assert.equal(formatDifficulty(1), "Einfach ●○○○○");
  assert.equal(formatDifficulty(5), "Extrem ●●●●●");
});

test("random level selection only uses unlocked alternatives", () => {
  const levels = [{ id: "first" }, { id: "second" }, { id: "locked" }];
  assert.equal(chooseRandomUnlockedLevel(levels, ["first", "second"], "first", () => 0), "second");
  assert.equal(chooseRandomUnlockedLevel(levels, ["first"], "first", () => 0.9), "first");
  assert.equal(chooseRandomUnlockedLevel(levels, [], "first"), null);
});

test("sprite loading reports deterministic progress", async () => {
  class FakeImage {
    listeners = new Map();
    addEventListener(type, listener) { this.listeners.set(type, listener); }
    set src(value) {
      this.source = value;
      queueMicrotask(() => this.listeners.get("load")());
    }
  }
  const updates = [];
  const assets = loadSprites(FakeImage, (progress) => updates.push(progress));
  await assets.ready;
  assert.equal(updates.length, assets.total);
  assert.deepEqual(updates.at(-1), { loaded: assets.total, total: assets.total, percent: 100 });
});

test("platforms and toilets render from the selected theme atlas", () => {
  const theme = LEVELS[1].theme;
  const atlas = { id: "sewer-atlas" };
  const sprites = { [theme.atlas]: atlas, platform: {}, toilet: {} };
  const calls = [];
  const ctx = { drawImage: (...args) => calls.push(args) };

  new Platform(100, 200).draw(ctx, 10, sprites, theme);
  new CheckPoint(300, 400, 1).draw(ctx, 10, sprites, theme);

  assert.deepEqual(calls[0], [atlas, ...theme.platformCrop, 90, 200, 200, 40]);
  assert.deepEqual(calls[1], [atlas, ...theme.toiletCrop, 290, 400, 40, 70]);
});

test("special flies modify score and time", () => {
  const stats = new RunStats();
  stats.update(10, true);
  stats.collectFly("gold");
  assert.equal(stats.flyScore, 1500);
  stats.collectFly("time");
  assert.equal(stats.elapsedSeconds, 5);
  assert.deepEqual(stats.specialFlies, { gold: 1, time: 1 });
  assert.deepEqual(stats.finish(2).specialFlies, { gold: 1, time: 1 });
});

test("finishing a level unlocks the next level and stores its record", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const store = new ProgressStore(storage);
  const progress = store.record(
    { score: 4000, elapsedSeconds: 70, fliesCollected: 20, medal: "Gold" },
    "bathroom-run",
    "sewer-shortcut"
  );
  assert.ok(progress.unlockedLevels.includes("sewer-shortcut"));
  assert.equal(progress.levelRecords["bathroom-run"].bestScore, 4000);
  assert.equal(progress.levelRecords["bathroom-run"].medal, "Gold");
});

test("bounce and fragile platforms expose their gameplay behavior", () => {
  const { player } = createLevel();
  const bounce = { position: { x: 100, y: 500 }, width: 200, height: 40, type: "bounce", active: true };
  player.position = { x: 120, y: 470 };
  player.previousPosition = { x: 120, y: 450 };
  player.velocity.y = 200;
  resolvePlatformCollisions(player, [bounce]);
  assert.ok(player.velocity.y < 0);

  const fragile = new Platform(100, 500, "fragile");
  player.position = { x: 120, y: 470 };
  player.previousPosition = { x: 120, y: 450 };
  player.velocity.y = 200;
  resolvePlatformCollisions(player, [fragile]);
  assert.equal(fragile.active, true);
  assert.ok(fragile.breakRemaining > 0);
});

test("only the fastest run replaces stored checkpoint splits", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const store = new ProgressStore(storage);
  const base = { score: 1000, fliesCollected: 1, medal: "Bronze", bestCombo: 1, falls: 0 };
  store.record({ ...base, elapsedSeconds: 50, checkpointSplits: [{ order: 1, elapsedSeconds: 20 }] });
  const slower = store.record({ ...base, elapsedSeconds: 60, checkpointSplits: [{ order: 1, elapsedSeconds: 30 }] });
  assert.equal(slower.levelRecords["bathroom-run"].bestSplits[0].elapsedSeconds, 20);
  const faster = store.record({ ...base, elapsedSeconds: 40, checkpointSplits: [{ order: 1, elapsedSeconds: 15 }] });
  assert.equal(faster.levelRecords["bathroom-run"].bestSplits[0].elapsedSeconds, 15);
});

test("fragile platforms return so they cannot permanently block a route", () => {
  const fragile = new Platform(100, 500, "fragile", { breakDelay: 0.4, respawnDuration: 2 });
  fragile.breakRemaining = 0.4;
  fragile.update(0.2);
  assert.equal(fragile.active, true);
  fragile.update(0.2);
  assert.equal(fragile.active, false);
  assert.equal(fragile.inactiveRemaining, 2);
  fragile.update(1.5);
  assert.equal(fragile.active, false);
  fragile.update(0.5);
  assert.equal(fragile.active, true);
});

test("moving platforms follow their configured axis and range", () => {
  const horizontal = new Platform(100, 500, "moving-x", { range: 120, speed: 90 });
  const vertical = new Platform(400, 300, "moving-y", { range: 80, speed: 60 });
  horizontal.update(0.5);
  vertical.update(0.5);
  assert.notEqual(horizontal.position.x, horizontal.origin.x);
  assert.equal(horizontal.position.y, horizontal.origin.y);
  assert.notEqual(vertical.position.y, vertical.origin.y);
  assert.equal(vertical.position.x, vertical.origin.x);
  assert.ok(Math.abs(horizontal.position.x - horizontal.origin.x) <= horizontal.range);
  assert.ok(Math.abs(vertical.position.y - vertical.origin.y) <= vertical.range);
});

test("moving platforms use the unmarked level artwork", () => {
  const theme = LEVELS[1].theme;
  const calls = { drawImage: 0, fillRect: 0, fillText: 0 };
  const ctx = {
    drawImage: () => calls.drawImage += 1,
    fillRect: () => calls.fillRect += 1,
    fillText: () => calls.fillText += 1,
  };
  new Platform(100, 200, "moving-x").draw(ctx, 0, { [theme.atlas]: {} }, theme);
  assert.deepEqual(calls, { drawImage: 1, fillRect: 0, fillText: 0 });
});

test("the player is carried by a supporting moving platform", () => {
  const player = new Player();
  const platform = new Platform(100, 500, "moving-x", { range: 100, speed: 100 });
  player.position = { x: 130, y: 460 };
  player.supportPlatform = platform;
  platform.update(0.5);
  const expectedX = player.position.x + platform.movementDelta.x;
  player.followSupportPlatform();
  assert.equal(player.position.x, expectedX);
  assert.equal(player.position.y, 460);
});

test("moving platforms push from the side without passing through the player", () => {
  const player = new Player();
  const platform = new Platform(100, 500, "moving-x");
  platform.previousPosition = { x: 100, y: 500 };
  platform.position = { x: 150, y: 500 };
  player.previousPosition = { x: 310, y: 500 };
  player.position = { x: 310, y: 500 };
  player.velocity.x = 0;
  resolvePlatformCollisions(player, [platform]);
  assert.equal(player.position.x, 350);
});

test("a descending platform releases the player after an underside hit", () => {
  const player = new Player();
  const platform = new Platform(100, 500, "moving-y", { range: 100, speed: 110 });
  platform.update(1 / 60);
  player.previousPosition = { x: 140, y: 550 };
  player.position = { x: 140, y: 520 };
  player.velocity.y = -1100;
  resolvePlatformCollisions(player, [platform]);
  assert.ok(platform.movementVelocity.y > 0);
  assert.ok(player.position.y > platform.position.y + platform.height);
  assert.ok(player.velocity.y > platform.movementVelocity.y);
});

test("advanced levels contain moving platforms", () => {
  const movingCounts = LEVELS.slice(1).map((level) =>
    level.platforms.filter(([, , type]) => type?.startsWith("moving-")).length
  );
  assert.ok(movingCounts.every((count) => count > 0));
  assert.ok(movingCounts.at(-1) >= 3);
});

test("timed platforms disable and return on a predictable cycle", () => {
  const platform = new Platform(100, 400, "timed", { activeDuration: 2, inactiveDuration: 1 });
  platform.update(1.9);
  assert.equal(platform.active, true);
  platform.update(0.2);
  assert.equal(platform.active, false);
  platform.update(1);
  assert.equal(platform.active, true);
});

test("inactive timed platforms have no collision", () => {
  const player = new Player();
  const platform = new Platform(100, 400, "timed", { activeDuration: 1, inactiveDuration: 2 });
  platform.update(1.1);
  player.previousPosition = { x: 140, y: 300 };
  player.position = { x: 140, y: 390 };
  player.velocity.y = 500;
  resolvePlatformCollisions(player, [platform]);
  assert.equal(player.position.y, 390);
  assert.equal(player.isGrounded, false);
});

test("conveyor platforms carry their supported player in both directions", () => {
  const player = new Player();
  const right = new Platform(100, 500, "conveyor-right", { surfaceSpeed: 180 });
  player.position = { x: 200, y: 460 };
  player.supportPlatform = right;
  player.followSupportPlatform(0.5);
  assert.equal(player.position.x, 290);

  const left = new Platform(100, 500, "conveyor-left", { surfaceSpeed: 120 });
  player.supportPlatform = left;
  player.followSupportPlatform(0.5);
  assert.equal(player.position.x, 230);
});

test("advanced levels use timed and conveyor platforms", () => {
  const advancedPlatforms = LEVELS.slice(1).flatMap(({ platforms }) => platforms);
  assert.ok(advancedPlatforms.some(([, , type]) => type === "timed"));
  assert.ok(advancedPlatforms.some(([, , type]) => type === "conveyor-left"));
  assert.ok(advancedPlatforms.some(([, , type]) => type === "conveyor-right"));
});

test("water jets alternate activity and launch the player", () => {
  const player = new Player();
  const water = new Hazard(100, 500, "water", { activeDuration: 1, inactiveDuration: 1 });
  player.position = { x: 110, y: 520 };
  assert.equal(water.touches(player), true);
  assert.equal(water.applyTo(player), "push");
  assert.ok(player.velocity.y < 0);
  assert.notEqual(player.velocity.x, 0);
  water.update(1.1);
  assert.equal(water.active, false);
  water.update(1);
  assert.equal(water.active, true);
});

test("brush hits respawn at the latest checkpoint and count as falls", () => {
  const player = new Player();
  const stats = new RunStats();
  const input = new InputController();
  stats.combo = 3;
  input.right = true;
  player.position = { x: 900, y: 600 };
  respawnAtCheckpoint(player, { x: 250, y: 300 }, stats, input);
  assert.deepEqual(player.position, { x: 250, y: 300 });
  assert.deepEqual(player.velocity, { x: 0, y: 0 });
  assert.equal(stats.falls, 1);
  assert.equal(stats.combo, 0);
  assert.equal(input.right, false);
  assert.ok(player.hazardGraceRemaining > 0);
  const brush = new Hazard(250, 300, "brush");
  assert.equal(brush.touches(player), false);
  player.update(1, input);
  player.position = { x: 250, y: 300 };
  assert.equal(brush.touches(player), true);
});

test("advanced levels contain both hazard types", () => {
  const hazardTypes = new Set(LEVELS.slice(1).flatMap((level) => level.hazards.map(([, , type]) => type)));
  assert.deepEqual(hazardTypes, new Set(["brush", "water"]));
});

test("Royal Flush remains a tall vertical level", () => {
  const level = createLevel("royal-flush");
  assert.equal(level.mode, "vertical");
  assert.equal(level.height, 3200);
  assert.equal(level.player.groundY, 3160);
});

test("Royal Flush uses exactly the same direct jump and movement as normal levels", () => {
  const normalPlayer = createLevel("bathroom-run").player;
  const royalPlayer = createLevel("royal-flush").player;
  const normalInput = new InputController();
  const royalInput = new InputController();
  normalPlayer.isGrounded = true;
  royalPlayer.isGrounded = true;
  normalInput.right = true;
  royalInput.right = true;
  normalInput.queueJump();
  royalInput.queueJump();
  normalPlayer.update(1 / 60, normalInput);
  royalPlayer.update(1 / 60, royalInput);
  assert.equal(royalPlayer.velocity.x, normalPlayer.velocity.x);
  assert.equal(royalPlayer.velocity.y, normalPlayer.velocity.y);

  royalInput.right = false;
  royalPlayer.update(1 / 60, royalInput);
  assert.equal(royalPlayer.velocity.x, 0);
});

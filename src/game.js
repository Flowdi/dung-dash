import {
  calculateViewport,
  GameState,
  GROUND_HEIGHT,
  MAX_FRAME_TIME,
} from "./config.js";
import { loadSprites } from "./assets.js";
import { InputController } from "./input.js";
import { createLevel } from "./level.js";
import { formatTime, RunStats } from "./score.js";
import { countCompletedMissions, ProgressStore } from "./storage.js";
import { LEVELS } from "./levels.js";
import { achievementProgressText, ACHIEVEMENTS } from "./achievements.js";
import {
  completedMissionIds,
  evaluateMissions,
  formatMissionProgress,
  countLevelMissionStars,
  countCampaignMissions,
  getMissionProgressState,
} from "./missions.js";
import { calculateCoverRect } from "./rendering.js";
import { respawnAtCheckpoint } from "./hazards.js";
import { formatDifficulty } from "./difficulty.js";
import { chooseRandomUnlockedLevel } from "./level-selection.js";
import { fullscreenButtonLabel, supportsFullscreen } from "./fullscreen.js";
import { copyText, createRunSummary } from "./run-summary.js";
import { buildLevelRecordStats } from "./level-record.js";
import { calculateCampaignProgress } from "./campaign-progress.js";
import { campaignButtonLabel, chooseCampaignLevel } from "./campaign-selection.js";
import { describeNextLevelGoal } from "./level-goal.js";
import { compareRunWithRecord } from "./result-comparison.js";
import { buildLevelPreview } from "./level-preview.js";
import { calculateRouteProgress } from "./route-progress.js";
import { resolveReplayLevel } from "./run-history.js";
import { parseProgressBackup, serializeProgressBackup } from "./progress-backup.js";
import { calculateCareerAverages } from "./career-stats.js";
import { calculateCheckpointProgress } from "./checkpoint-progress.js";
import { buildFlyBreakdown } from "./fly-preview.js";
import { buildPlatformBreakdown } from "./platform-preview.js";
import { buildPauseSummary } from "./pause-summary.js";
import { compareCheckpointSplits } from "./split-comparison.js";
import { calculateComboProgress } from "./combo-progress.js";
import { calculateCollectionProgress } from "./collection-progress.js";
import { projectCurrentMedal } from "./medal-projection.js";
import { buildRunImprovementTips } from "./run-tips.js";
import { calculateProjectedScore } from "./score-projection.js";
import { compareProjectedScore } from "./score-pace.js";
import { buildMedalRequirements } from "./medal-guide.js";
import { analyzeRun } from "./run-analysis.js";
import { buildPauseHelp } from "./pause-help.js";
import { calculateBestCollection } from "./collection-mastery.js";
import { calculateMasteryProgress, levelMasteryLabel } from "./level-mastery.js";
import { buildSpecialFlySummary } from "./special-fly-summary.js";
import { formatRunDate } from "./run-date.js";
import { buildDailyRecordBadges, buildRecordBadges } from "./record-badges.js";
import { chooseDailyLevel, dailyCompletionText, dailyLevelButtonLabel } from "./daily-level.js";
import { playDateKey } from "./play-activity.js";
import { visibleDailyStreak } from "./daily-level.js";
import { formatActivityDate } from "./play-activity.js";
import {
  findReachedCheckpoint,
  resolveBlockadeCollisions,
  resolvePlatformCollisions,
} from "./physics.js";

export const shouldPauseWhenHidden = (state, hidden) => hidden && state === GameState.PLAYING;

export class Game {
  constructor(documentObject, windowObject) {
    this.document = documentObject;
    this.window = windowObject;
    this.canvas = documentObject.getElementById("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.startScreen = documentObject.querySelector(".start-screen");
    this.checkpointScreen = documentObject.querySelector(".checkpoint-screen");
    this.checkpointTitle = documentObject.getElementById("checkpoint-title");
    this.checkpointMessage = documentObject.getElementById("checkpoint-message");
    this.score = documentObject.querySelector(".score");
    this.startButton = documentObject.getElementById("start-btn");
    this.continueButton = documentObject.getElementById("continue-btn");
    this.levelSelect = documentObject.getElementById("level-select");
    this.randomLevelButton = documentObject.getElementById("random-level-btn");
    this.dailyLevelButton = documentObject.getElementById("daily-level-btn");
    this.levelDescription = documentObject.getElementById("level-description");
    this.levelPreview = documentObject.getElementById("level-preview");
    this.flyPreview = documentObject.getElementById("fly-preview");
    this.platformPreview = documentObject.getElementById("platform-preview");
    this.medalGuideList = documentObject.getElementById("medal-guide-list");
    this.levelRecordCard = documentObject.getElementById("level-record-card");
    this.missionList = documentObject.getElementById("mission-list");
    this.missionStars = documentObject.getElementById("mission-stars");
    this.careerStats = documentObject.getElementById("career-stats");
    this.campaignProgress = documentObject.getElementById("campaign-progress");
    this.campaignProgressLabel = documentObject.getElementById("campaign-progress-label");
    this.campaignProgressFill = documentObject.getElementById("campaign-progress-fill");
    this.medalSummary = documentObject.getElementById("medal-summary");
    this.recentRunsList = documentObject.getElementById("recent-runs-list");
    this.clearRecentRunsButton = documentObject.getElementById("clear-recent-runs-btn");
    this.achievementList = documentObject.getElementById("achievement-list");
    this.resetProgressButton = documentObject.getElementById("reset-progress-btn");
    this.exportProgressButton = documentObject.getElementById("export-progress-btn");
    this.importProgressButton = documentObject.getElementById("import-progress-btn");
    this.reducedMotionToggle = documentObject.getElementById("reduced-motion-toggle");
    this.highContrastToggle = documentObject.getElementById("high-contrast-toggle");
    this.largeHudToggle = documentObject.getElementById("large-hud-toggle");
    this.focusModeToggle = documentObject.getElementById("focus-mode-toggle");
    this.progressResetStatus = documentObject.getElementById("progress-reset-status");
    this.restartButton = documentObject.getElementById("restart-btn");
    this.nextLevelButton = documentObject.getElementById("next-level-btn");
    this.levelMenuButton = documentObject.getElementById("level-menu-btn");
    this.resultBreakdown = documentObject.getElementById("result-breakdown");
    this.resultComparison = documentObject.getElementById("result-comparison");
    this.resultPerformance = documentObject.getElementById("result-performance");
    this.resultSplits = documentObject.getElementById("result-splits");
    this.resultMissions = documentObject.getElementById("result-missions");
    this.resultTips = documentObject.getElementById("result-tips");
    this.copyResultButton = documentObject.getElementById("copy-result-btn");
    this.pauseButton = documentObject.getElementById("pause-btn");
    this.resetRunButton = documentObject.getElementById("reset-run-btn");
    this.checkpointRetryButton = documentObject.getElementById("checkpoint-retry-btn");
    this.fullscreenButton = documentObject.getElementById("fullscreen-btn");
    this.fliesCollectedElement = documentObject.getElementById("flies-collected");
    this.totalFliesElement = documentObject.getElementById("total-flies");
    this.collectionProgress = documentObject.getElementById("collection-progress");
    this.collectionProgressFill = documentObject.getElementById("collection-progress-fill");
    this.timerElement = documentObject.getElementById("run-time");
    this.runScoreElement = documentObject.getElementById("run-score");
    this.runFallsElement = documentObject.getElementById("run-falls");
    this.medalProjectionElement = documentObject.getElementById("medal-projection");
    this.scorePaceElement = documentObject.getElementById("score-pace");
    this.comboElement = documentObject.getElementById("combo");
    this.comboProgress = documentObject.getElementById("combo-progress");
    this.comboProgressFill = documentObject.getElementById("combo-progress-fill");
    this.currentMissionsElement = documentObject.getElementById("current-missions");
    this.checkpointProgressElement = documentObject.getElementById("checkpoint-progress");
    this.routeProgress = documentObject.getElementById("route-progress");
    this.routeProgressLabel = documentObject.getElementById("route-progress-label");
    this.routeProgressFill = documentObject.getElementById("route-progress-fill");
    this.input = new InputController();
    this.assets = loadSprites(windowObject.Image, ({ loaded, total }) => {
      this.startButton.textContent = loaded === total
        ? "Spiel starten"
        : `Grafiken laden ${loaded}/${total}`;
    });
    this.startButton.textContent = `Grafiken laden 0/${this.assets.total}`;
    this.state = GameState.READY;
    this.animationFrameId = null;
    this.messageTimeout = null;
    this.previousFrameTime = null;
    this.cameraX = 0;
    this.cameraY = 0;
    this.fliesCollected = 0;
    this.stats = new RunStats();
    this.lastSafePosition = { x: 100, y: 400 };
    this.nextLevelId = null;
    this.activeLevelRecord = null;
    this.lastRunSummary = "";
    this.activeDailyDate = null;
    let storage = null;
    try {
      storage = windowObject.localStorage;
    } catch {
      // file:// und strenge Privatsphärenmodi können den Zugriff vollständig sperren.
    }
    this.progressStore = new ProgressStore(storage);
    this.viewport = calculateViewport(windowObject.innerWidth, windowObject.innerHeight, windowObject.devicePixelRatio);
    this.selectedLevelId = LEVELS[0].id;
  }

  initialize() {
    const savedProgress = this.progressStore.load();
    if (savedProgress.unlockedLevels.includes(savedProgress.selectedLevelId)) {
      this.selectedLevelId = savedProgress.selectedLevelId;
    }
    this.input.bind(
      this.window,
      [...this.document.querySelectorAll("[data-control]")],
      {
        onPause: () => this.togglePause(),
        onRestart: () => this.restartCurrentLevel(),
        onFullscreen: () => this.toggleFullscreen(),
        onCheckpoint: () => this.retryCheckpoint(),
        onFocus: () => this.toggleFocusMode(),
        shouldHandleKeyboard: () => this.state === GameState.PLAYING || this.state === GameState.PAUSED,
      }
    );
    this.startButton.addEventListener("click", () => { this.activeDailyDate = null; this.start(); });
    this.continueButton.addEventListener("click", () => this.continueCampaign());
    this.levelSelect.addEventListener("change", () => {
      this.selectedLevelId = this.levelSelect.value;
      this.progressStore.selectLevel(this.selectedLevelId);
      this.updateLevelDescription();
      this.renderMissions();
    });
    this.restartButton.addEventListener("click", () => this.reset());
    this.nextLevelButton.addEventListener("click", () => this.startNextLevel());
    this.levelMenuButton.addEventListener("click", () => this.returnToLevelSelect());
    this.pauseButton.addEventListener("click", () => this.togglePause());
    this.resetRunButton.addEventListener("click", () => this.restartCurrentLevel());
    this.checkpointRetryButton.addEventListener("click", () => this.retryCheckpoint());
    this.copyResultButton.addEventListener("click", () => this.copyRunResult());
    this.fullscreenButton.addEventListener("click", () => this.toggleFullscreen());
    this.document.addEventListener?.("fullscreenchange", () => this.updateFullscreenButton());
    this.resetProgressButton.addEventListener("click", () => this.resetProgress());
    this.exportProgressButton.addEventListener("click", () => this.exportProgress());
    this.importProgressButton.addEventListener("click", () => this.importProgress());
    this.clearRecentRunsButton.addEventListener("click", () => this.clearRecentRuns());
    this.reducedMotionToggle.addEventListener("change", () => {
      this.progressStore.setReducedMotion(this.reducedMotionToggle.checked);
      this.applyMotionPreference(this.reducedMotionToggle.checked);
    });
    this.highContrastToggle.addEventListener("change", () => {
      this.progressStore.setHighContrast(this.highContrastToggle.checked);
      this.applyHighContrastPreference(this.highContrastToggle.checked);
    });
    this.largeHudToggle.addEventListener("change", () => {
      this.progressStore.setLargeHud(this.largeHudToggle.checked);
      this.applyLargeHudPreference(this.largeHudToggle.checked);
    });
    this.focusModeToggle.addEventListener("change", () => this.setFocusMode(this.focusModeToggle.checked));
    this.document.addEventListener?.("visibilitychange", () => {
      if (shouldPauseWhenHidden(this.state, this.document.hidden)) this.togglePause();
      if (!this.document.hidden) this.refreshDailyMenu();
    });
    this.window.setInterval(() => this.refreshDailyMenu(), 15_000);
    this.randomLevelButton.addEventListener("click", () => this.selectRandomLevel());
    this.dailyLevelButton.addEventListener("click", () => this.startDailyLevel());
    this.window.addEventListener("resize", () => this.resize());
    this.resize();
    this.renderLevelOptions();
    this.renderProgress();
    this.renderMissions();
  }

  renderLevelOptions() {
    const progress = this.progressStore.load();
    this.levelSelect.replaceChildren();
    LEVELS.forEach((definition, index) => {
      const option = this.document.createElement("option");
      const unlocked = progress.unlockedLevels.includes(definition.id);
      const record = progress.levelRecords?.[definition.id];
      option.value = definition.id;
      option.disabled = !unlocked;
      const stars = countLevelMissionStars(definition.missions, record?.missions);
      const collection = record ? calculateBestCollection(record.bestFlies, definition.flies.length) : null;
      option.textContent = `${index + 1}. ${definition.name}` +
        ` · ${formatDifficulty(definition.difficulty)}` +
        `${record?.medal ? ` · ${record.medal}` : ""}` +
        `${record?.bestTime != null ? ` · ${formatTime(record.bestTime)}` : ""}` +
        `${collection ? ` · ${collection.percent}% Fliegen` : ""}` +
        `${stars ? ` · ${stars}/${definition.missions.length} ★` : ""}${unlocked ? "" : " 🔒"}`;
      this.levelSelect.append(option);
    });
    if (![...this.levelSelect.options].some((option) => option.value === this.selectedLevelId && !option.disabled)) {
      this.selectedLevelId = progress.unlockedLevels[0] ?? LEVELS[0].id;
    }
    this.levelSelect.value = this.selectedLevelId;
    const campaignChoice = chooseCampaignLevel(LEVELS, progress);
    this.continueButton.textContent = campaignButtonLabel(campaignChoice.reason);
    this.continueButton.disabled = !campaignChoice.levelId;
    this.renderDailyButton(progress, playDateKey(Date.now()));
    this.updateLevelDescription();
  }

  refreshDailyMenu() {
    if (this.state !== GameState.READY || this.document.hidden) return;
    const today = playDateKey(Date.now());
    if (this.dailyMenuDate === today) return;
    this.renderDailyButton(this.progressStore.load(), today);
    this.renderProgress();
  }

  renderDailyButton(progress, today) {
    this.dailyMenuDate = today;
    const dailyLevelId = chooseDailyLevel(LEVELS, progress.unlockedLevels, today);
    const dailyLevel = LEVELS.find(({ id }) => id === dailyLevelId);
    this.dailyLevelButton.textContent = dailyLevelButtonLabel(
      dailyLevel?.name, progress.lastDailyDate === today,
      visibleDailyStreak(progress.currentDailyStreak, progress.lastDailyDate, today)
    );
    this.dailyLevelButton.disabled = !dailyLevelId;
  }

  continueCampaign() {
    this.activeDailyDate = null;
    const choice = chooseCampaignLevel(LEVELS, this.progressStore.load());
    if (!choice.levelId) return;
    this.selectedLevelId = choice.levelId;
    this.progressStore.selectLevel(choice.levelId);
    this.levelSelect.value = choice.levelId;
    this.updateLevelDescription();
    this.renderMissions();
    this.start();
  }

  startDailyLevel() {
    const progress = this.progressStore.load();
    const dateKey = playDateKey(Date.now());
    const levelId = chooseDailyLevel(LEVELS, progress.unlockedLevels, dateKey);
    if (!levelId) return;
    this.activeDailyDate = dateKey;
    this.selectedLevelId = levelId;
    this.progressStore.selectLevel(levelId);
    this.levelSelect.value = levelId;
    this.updateLevelDescription();
    this.renderMissions();
    this.start();
  }

  updateLevelDescription() {
    const definition = LEVELS.find((level) => level.id === this.selectedLevelId) ?? LEVELS[0];
    const record = this.progressStore.load().levelRecords?.[definition.id];
    this.levelDescription.textContent = `${formatDifficulty(definition.difficulty)} · ${definition.description}`;
    this.levelPreview.replaceChildren(...buildLevelPreview(definition).map(([label, value]) => {
      const item = this.document.createElement("p");
      item.innerHTML = `<span>${label}</span><strong>${value}</strong>`;
      return item;
    }));
    this.flyPreview.replaceChildren(...buildFlyBreakdown(definition.flies).map(({ type, label, effect, count }) => {
      const item = this.document.createElement("p");
      item.className = type;
      item.innerHTML = `<span aria-hidden="true">●</span><strong>${count}× ${label}</strong><small>${effect}</small>`;
      return item;
    }));
    this.platformPreview.replaceChildren(...buildPlatformBreakdown(definition.platforms).map(({ type, label, effect, count }) => {
      const item = this.document.createElement("p");
      item.className = type;
      item.innerHTML = `<strong>${count}× ${label}</strong><small>${effect}</small>`;
      return item;
    }));
    this.medalGuideList.replaceChildren(...buildMedalRequirements(definition.flies.length).map(({ medal, icon, requirement }) => {
      const item = this.document.createElement("p");
      item.innerHTML = `<span aria-hidden="true">${icon}</span><strong>${medal}</strong><small>${requirement}</small>`;
      return item;
    }));
    const stats = buildLevelRecordStats(record, definition.missions, definition.flies.length);
    const nextGoal = describeNextLevelGoal(definition, record);
    this.levelRecordCard.classList.toggle("empty", !stats);
    if (!stats) {
      this.levelRecordCard.innerHTML = `<strong>Dein Levelrekord</strong><span>Noch kein Abschluss</span><small>${nextGoal}</small>`;
      return;
    }
    this.levelRecordCard.innerHTML = `<strong>Dein Levelrekord</strong><span class="mastery-status">${levelMasteryLabel(definition, record)}</span><div>${stats.map(([label, value]) =>
      `<p><span>${label}</span><strong>${value}</strong></p>`
    ).join("")}</div><small>${nextGoal}</small>`;
  }

  selectRandomLevel() {
    const progress = this.progressStore.load();
    const levelId = chooseRandomUnlockedLevel(
      LEVELS,
      progress.unlockedLevels,
      this.selectedLevelId
    );
    if (!levelId) return;
    this.selectedLevelId = levelId;
    this.progressStore.selectLevel(this.selectedLevelId);
    this.levelSelect.value = this.selectedLevelId;
    this.updateLevelDescription();
    this.renderMissions();
    this.levelSelect.focus();
  }

  renderMissions() {
    const definition = LEVELS.find((level) => level.id === this.selectedLevelId) ?? LEVELS[0];
    const savedIds = this.progressStore.load().levelRecords?.[definition.id]?.missions;
    const completed = new Set(Array.isArray(savedIds) ? savedIds : []);
    this.missionStars.textContent = `${countLevelMissionStars(definition.missions, savedIds)}/${definition.missions.length} ★`;
    this.missionList.replaceChildren(...definition.missions.map((mission) => {
      const item = this.document.createElement("p");
      const isCompleted = completed.has(mission.id);
      item.className = `mission${isCompleted ? " completed" : ""}`;
      item.innerHTML = `<span aria-hidden="true">${isCompleted ? "★" : "☆"}</span><span>${mission.label}</span>`;
      return item;
    }));
  }

  renderProgress() {
    const progress = this.progressStore.load();
    this.reducedMotionToggle.checked = progress.preferences?.reducedMotion === true;
    this.applyMotionPreference(this.reducedMotionToggle.checked);
    this.highContrastToggle.checked = progress.preferences?.highContrast === true;
    this.applyHighContrastPreference(this.highContrastToggle.checked);
    this.largeHudToggle.checked = progress.preferences?.largeHud === true;
    this.applyLargeHudPreference(this.largeHudToggle.checked);
    this.focusModeToggle.checked = progress.preferences?.focusMode === true;
    this.applyFocusMode(this.focusModeToggle.checked);
    const averages = calculateCareerAverages(progress);
    const campaign = calculateCampaignProgress(progress, LEVELS);
    const mastery = calculateMasteryProgress(progress, LEVELS);
    this.campaignProgress.setAttribute("aria-valuenow", String(campaign.percent));
    this.campaignProgressLabel.textContent = `${campaign.completedLevels}/${campaign.totalLevels} Level abgeschlossen · ${campaign.percent}% · Meisterschaft ${mastery.percent}%`;
    this.campaignProgressFill.style.width = `${campaign.percent}%`;
    const stats = [
      ["Läufe", progress.totalRuns],
      ["Fliegen", progress.totalFlies],
      ["Goldfliegen", progress.specialFlies.gold],
      ["Zeitfliegen", progress.specialFlies.time],
      ["Spielzeit", formatTime(progress.totalPlayTime)],
      ["Aktive Tage", progress.activeDays],
      ["Zuletzt gespielt", formatActivityDate(progress.lastActiveDate)],
      ["Aktuelle Tagesserie", `${progress.currentActivityStreak} Tage`],
      ["Beste Tagesserie", `${progress.bestActivityStreak} Tage`],
      ["Tageslevel", progress.dailyCompletions],
      ["Letztes Tageslevel", formatActivityDate(progress.lastDailyDate)],
      ["Aktuelle Tageslevel-Serie", `${visibleDailyStreak(progress.currentDailyStreak, progress.lastDailyDate, playDateKey(Date.now()))} Tage`],
      ["Beste Tageslevel-Serie", `${progress.bestDailyStreak} Tage`],
      ["Perfekte Tageslevel", progress.perfectDailyCompletions],
      ["Tageslevel-Highscore", progress.bestDailyScore],
      ["Tageslevel-Bestzeit", progress.bestDailyTime == null ? "–" : formatTime(progress.bestDailyTime)],
      ["Treffer", progress.totalFalls],
      ["Beste Combo", `×${progress.bestCombo}`],
      ["Fehlerfrei", progress.flawlessRuns],
      ["Perfekte Läufe", progress.perfectRuns],
      ["Aktuelle Perfekt-Serie", `×${progress.currentPerfectStreak}`],
      ["Beste Perfekt-Serie", `×${progress.bestPerfectStreak}`],
      ["Score-Rekorde", progress.scoreRecords],
      ["Zeit-Rekorde", progress.timeRecords],
      ["Highscore", progress.bestScore],
      ["Ø Score", averages.score],
      ["Ø Treffer", averages.falls],
      ["Bestzeit", progress.bestTime === null ? "–" : formatTime(progress.bestTime)],
      ["Sterne", `${countCompletedMissions(progress)}/${countCampaignMissions(LEVELS)}`],
      ["Gemeistert", `${mastery.masteredLevels}/${mastery.totalLevels}`],
    ];
    this.careerStats.replaceChildren(...stats.map(([label, value]) => {
      const item = this.document.createElement("p");
      item.innerHTML = `<span>${label}</span><strong>${value}</strong>`;
      return item;
    }));
    const medalIcons = { Bronze: "🥉", Silber: "🥈", Gold: "🥇" };
    this.medalSummary.replaceChildren(...Object.entries(medalIcons).map(([medal, icon]) => {
      const item = this.document.createElement("p");
      item.setAttribute("aria-label", `${medal}: ${progress.medals[medal] ?? 0}`);
      item.innerHTML = `<span aria-hidden="true">${icon}</span><strong>${progress.medals[medal] ?? 0}</strong>`;
      return item;
    }));
    const recentRuns = progress.recentRuns ?? [];
    this.clearRecentRunsButton.hidden = recentRuns.length === 0;
    this.recentRunsList.classList.toggle("empty", recentRuns.length === 0);
    this.recentRunsList.replaceChildren(...(recentRuns.length ? recentRuns.map((run) => {
      const item = this.document.createElement("p");
      const levelName = LEVELS.find(({ id }) => id === run.levelId)?.name ?? run.levelId;
      const title = this.document.createElement("strong");
      title.textContent = levelName;
      const completedAt = formatRunDate(run.completedAt);
      if (completedAt) title.textContent += ` · ${completedAt}`;
      const score = this.document.createElement("span");
      const recordBadges = buildRecordBadges(run.recordFlags);
      recordBadges.push(...buildDailyRecordBadges(run.dailyRecordFlags));
      score.textContent = `${run.daily ? "📅 Tageslevel · " : ""}${run.perfect ? "🏆 Perfekt · " : ""}${run.medal ?? "–"} · ${run.score} Punkte` +
        (recordBadges.length ? ` · 🏅 ${recordBadges.join(" + ")}` : "");
      const details = this.document.createElement("span");
      const flyTotal = run.totalFlies ? `/${run.totalFlies}` : "";
      const time = run.elapsedSeconds == null ? "Zeit unbekannt" : formatTime(run.elapsedSeconds);
      details.textContent = `${time} · ${run.fliesCollected}${flyTotal} Fliegen · ${run.falls} Treffer`;
      const replay = this.document.createElement("button");
      replay.type = "button";
      replay.textContent = "Level wiederholen";
      replay.addEventListener("click", () => this.replayHistoryLevel(run.levelId));
      item.append(title, score, details, replay);
      return item;
    }) : [(() => {
      const item = this.document.createElement("p");
      item.textContent = "Noch keine Läufe gespeichert.";
      return item;
    })()]));

    const unlocked = new Set(progress.achievements ?? []);
    this.achievementList.replaceChildren(...ACHIEVEMENTS.map((achievement) => {
      const item = this.document.createElement("article");
      const isUnlocked = unlocked.has(achievement.id);
      item.className = `achievement${isUnlocked ? " unlocked" : ""}`;
      item.setAttribute("aria-label", `${achievement.name}: ${isUnlocked ? "freigeschaltet" : "gesperrt"}`);
      const progressText = isUnlocked ? "Abgeschlossen" : achievementProgressText(achievement.id, progress);
      item.innerHTML = `<span aria-hidden="true">${isUnlocked ? "🏆" : "🔒"}</span><div><strong>${achievement.name}</strong><small>${achievement.description}</small><small class="achievement-progress">${progressText}</small></div>`;
      return item;
    }));
  }

  applyMotionPreference(reduced) {
    this.document.body.classList.toggle("reduce-motion", reduced);
  }

  applyHighContrastPreference(enabled) {
    this.document.body.classList.toggle("high-contrast", enabled);
  }

  applyLargeHudPreference(enabled) {
    this.document.body.classList.toggle("large-hud", enabled);
  }

  applyFocusMode(enabled) {
    this.document.body.classList.toggle("focus-mode", enabled);
  }

  setFocusMode(enabled) {
    const progress = this.progressStore.setFocusMode(enabled);
    this.focusModeToggle.checked = progress.preferences.focusMode;
    this.applyFocusMode(progress.preferences.focusMode);
  }

  toggleFocusMode() {
    this.setFocusMode(!this.document.body.classList.contains("focus-mode"));
  }

  replayHistoryLevel(levelId) {
    const replayLevelId = resolveReplayLevel(LEVELS, this.progressStore.load(), levelId);
    if (!replayLevelId) return;
    this.activeDailyDate = null;
    this.selectedLevelId = replayLevelId;
    this.progressStore.selectLevel(replayLevelId);
    this.levelSelect.value = replayLevelId;
    this.updateLevelDescription();
    this.renderMissions();
    this.start();
  }

  clearRecentRuns() {
    if (!this.window.confirm("Nur die Liste der letzten Läufe leeren? Deine Rekorde bleiben erhalten.")) return;
    this.progressStore.clearRecentRuns();
    this.renderProgress();
    this.progressResetStatus.textContent = "Laufhistorie wurde geleert; Rekorde und Fortschritt bleiben erhalten.";
  }

  resetProgress() {
    if (!this.window.confirm("Wirklich alle Rekorde, Sterne und Freischaltungen löschen?")) return;
    this.progressStore.clear();
    this.selectedLevelId = LEVELS[0].id;
    this.renderLevelOptions();
    this.renderProgress();
    this.renderMissions();
    this.progressResetStatus.textContent = "Fortschritt wurde zurückgesetzt.";
    this.levelSelect.focus();
  }

  async exportProgress() {
    try {
      const backup = serializeProgressBackup(this.progressStore.load());
      const copied = await copyText(backup, this.window.navigator, this.document);
      this.progressResetStatus.textContent = copied
        ? "Spielstand wurde in die Zwischenablage kopiert."
        : "Spielstand konnte nicht kopiert werden.";
    } catch {
      this.progressResetStatus.textContent = "Spielstand konnte nicht kopiert werden.";
    }
  }

  importProgress() {
    const text = this.window.prompt("Füge hier deine Dung-Dash-Spielstandsicherung ein:");
    if (text === null) return;
    try {
      const imported = parseProgressBackup(text);
      if (!this.window.confirm("Aktuellen Spielstand durch diese Sicherung ersetzen?")) return;
      const progress = this.progressStore.replace(imported);
      this.selectedLevelId = progress.selectedLevelId;
      this.renderLevelOptions();
      this.renderProgress();
      this.renderMissions();
      this.progressResetStatus.textContent = "Spielstand wurde erfolgreich wiederhergestellt.";
    } catch (error) {
      this.progressResetStatus.textContent = error.message;
    }
  }

  async start() {
    if (this.state !== GameState.READY && this.state !== GameState.ERROR) return;
    if (this.startButton.disabled) return;
    const levelId = this.selectedLevelId;
    const dailyDate = this.activeDailyDate;
    this.startButton.disabled = true;
    try {
      await this.assets.ready;
      this.selectedLevelId = levelId;
      this.activeDailyDate = dailyDate;
      this.progressStore.selectLevel(levelId);
      this.startScreen.style.display = "none";
      this.score.style.display = "block";
      this.reset();
    } catch (error) {
      this.state = GameState.ERROR;
      this.startButton.disabled = false;
      this.showMessage("Fehler", error.message, false);
    }
  }

  reset() {
    if (this.animationFrameId !== null) this.window.cancelAnimationFrame(this.animationFrameId);
    if (this.messageTimeout !== null) this.window.clearTimeout(this.messageTimeout);
    this.level = createLevel(this.selectedLevelId);
    this.activeLevelRecord = this.progressStore.load().levelRecords?.[this.selectedLevelId] ?? null;
    this.document.body.classList.add("game-running");
    this.input.reset();
    this.cameraX = 0;
    this.cameraY = Math.max(0, this.level.height - this.viewport.viewportHeight);
    this.fliesCollected = 0;
    this.stats = new RunStats();
    this.lastSafePosition = { ...this.level.player.position };
    this.fliesCollectedElement.textContent = "0";
    this.totalFliesElement.textContent = String(this.level.flies.length);
    this.updateHud();
    this.checkpointScreen.style.display = "none";
    this.checkpointScreen.classList.remove("toast");
    this.checkpointScreen.classList.remove("results");
    this.resultBreakdown.hidden = true;
    this.resultComparison.hidden = true;
    this.resultPerformance.hidden = true;
    this.resultSplits.hidden = true;
    this.resultMissions.hidden = true;
    this.resultTips.hidden = true;
    this.copyResultButton.hidden = true;
    this.copyResultButton.textContent = "Ergebnis kopieren";
    this.lastRunSummary = "";
    this.restartButton.style.display = "none";
    this.nextLevelButton.style.display = "none";
    this.levelMenuButton.style.display = "none";
    this.pauseButton.hidden = false;
    this.resetRunButton.hidden = false;
    this.checkpointRetryButton.hidden = false;
    this.pauseButton.textContent = "Pause";
    this.pauseButton.setAttribute("aria-pressed", "false");
    this.previousFrameTime = null;
    this.state = GameState.PLAYING;
    this.updateFullscreenButton();
    this.animationFrameId = this.window.requestAnimationFrame((time) => this.animate(time));
  }

  resize() {
    this.viewport = calculateViewport(
      this.window.innerWidth,
      this.window.innerHeight,
      this.window.devicePixelRatio
    );
    this.canvas.width = Math.round(this.window.innerWidth * this.viewport.devicePixelRatio);
    this.canvas.height = Math.round(this.window.innerHeight * this.viewport.devicePixelRatio);
    this.canvas.style.width = `${this.window.innerWidth}px`;
    this.canvas.style.height = `${this.window.innerHeight}px`;
    const levelWidth = this.level?.width ?? LEVELS[0].width;
    const levelHeight = this.level?.height ?? 800;
    this.cameraX = Math.min(this.cameraX, Math.max(0, levelWidth - this.viewport.viewportWidth));
    this.cameraY = Math.min(this.cameraY, Math.max(0, levelHeight - this.viewport.viewportHeight));
  }

  update(deltaTime) {
    const { player, platforms, blockades, flies, checkpoints, hazards } = this.level;
    this.stats.update(deltaTime, this.input.left || this.input.right || this.input.hasBufferedJump);
    platforms.forEach((platform) => platform.update(deltaTime));
    player.followSupportPlatform(deltaTime);
    player.update(deltaTime, this.input, this.state === GameState.PLAYING);
    resolvePlatformCollisions(player, platforms);
    resolveBlockadeCollisions(player, blockades);
    hazards.forEach((hazard) => hazard.update(deltaTime));

    for (const hazard of hazards) {
      if (!hazard.touches(player)) continue;
      const effect = hazard.applyTo(player);
      if (effect === "respawn") {
        respawnAtCheckpoint(player, this.lastSafePosition, this.stats, this.input);
        this.showMessage("Autsch!", "Zurück zum letzten Checkpoint.");
        this.updateHud();
        return;
      }
    }

    flies.forEach((fly) => {
      if (fly.collectIfTouching(player)) {
        this.fliesCollected += 1;
        this.stats.collectFly(fly.type);
        this.fliesCollectedElement.textContent = String(this.fliesCollected);
      }
    });

    const checkpoint = findReachedCheckpoint(player, checkpoints);
    if (checkpoint) {
      checkpoint.claimed = true;
      const split = this.stats.recordCheckpoint(checkpoint.order);
      if (checkpoint === checkpoints.at(-1)) this.finish();
      else {
        const [comparedSplit] = compareCheckpointSplits([split], this.activeLevelRecord?.bestSplits);
        const comparison = ` · ${comparedSplit.comparison}`;
        this.lastSafePosition = {
          x: Math.max(0, player.position.x - 60),
          y: player.position.y,
        };
        this.showMessage(
          `Checkpoint ${checkpoint.order}/${checkpoints.length}`,
          `Zwischenzeit ${formatTime(split.elapsedSeconds)} · Abschnitt ${formatTime(split.sectionSeconds)}${comparison}`
        );
      }
    }

    const targetX = player.position.x - this.viewport.viewportWidth * 0.4;
    this.cameraX = Math.max(0, Math.min(targetX, this.level.width - this.viewport.viewportWidth));
    const targetY = player.position.y - this.viewport.viewportHeight * 0.55;
    this.cameraY = Math.max(0, Math.min(targetY, this.level.height - this.viewport.viewportHeight));
    this.updateHud();
  }

  updateHud() {
    const collection = calculateCollectionProgress(this.fliesCollected, this.level?.flies.length ?? 0);
    this.collectionProgress.setAttribute("aria-valuenow", String(collection.percent));
    this.collectionProgress.classList.toggle("complete", collection.complete);
    this.collectionProgressFill.style.width = `${collection.percent}%`;
    this.timerElement.textContent = formatTime(this.stats.elapsedSeconds);
    const projectedScore = calculateProjectedScore(
      this.stats,
      this.level?.flies.length ?? 0
    );
    this.runScoreElement.textContent = String(projectedScore);
    const scorePace = compareProjectedScore(projectedScore, this.activeLevelRecord?.bestScore);
    this.scorePaceElement.textContent = scorePace.text;
    this.scorePaceElement.className = `score-pace${scorePace.ahead ? " ahead" : ""}`;
    this.runFallsElement.textContent = String(this.stats.falls);
    const projectedMedal = projectCurrentMedal(this.stats, this.level?.flies.length ?? 0);
    this.medalProjectionElement.textContent = `Medaille bei Abschluss: ${projectedMedal}`;
    this.medalProjectionElement.className = `medal-projection ${projectedMedal.toLowerCase()}`;
    this.comboElement.textContent = this.stats.combo > 1 ? `Combo ×${this.stats.combo}` : "";
    const comboProgress = calculateComboProgress(this.stats.comboRemaining);
    this.comboProgress.hidden = !comboProgress.active;
    this.comboProgressFill.style.width = `${comboProgress.percent}%`;
    if (this.level) {
      const checkpointProgress = calculateCheckpointProgress(this.level.checkpoints);
      this.checkpointProgressElement.textContent = `Toiletten: ${checkpointProgress.reached}/${checkpointProgress.total}`;
      const routePercent = calculateRouteProgress(this.level);
      this.routeProgress.setAttribute("aria-valuenow", String(routePercent));
      this.routeProgressLabel.textContent = `Strecke: ${routePercent}%`;
      this.routeProgressFill.style.width = `${routePercent}%`;
      const missionMarkup = this.level.missions.map((mission) => {
        const state = getMissionProgressState(mission, this.stats, projectedScore);
        return `<span class="${state}">${formatMissionProgress(mission, this.stats, projectedScore)}</span>`;
      }).join("");
      if (this.currentMissionsElement.innerHTML !== missionMarkup) {
        this.currentMissionsElement.innerHTML = missionMarkup;
      }
    }
  }

  finish() {
    this.state = GameState.FINISHED;
    this.input.reset();
    const result = this.stats.finish(this.level.flies.length);
    const missionResults = evaluateMissions(this.level.missions, result);
    const missionsCompletedThisRun = completedMissionIds(this.level.missions, result);
    const levelIndex = LEVELS.findIndex((level) => level.id === this.level.id);
    const nextLevelId = LEVELS[levelIndex + 1]?.id ?? null;
    const previousProgress = this.progressStore.load();
    const previousRecord = previousProgress.levelRecords?.[this.level.id];
    const completedBefore = new Set(previousRecord?.missions ?? []);
    const newMissions = missionResults.filter(({ id, completed }) => completed && !completedBefore.has(id));
    const progress = this.progressStore.record(
      result, this.level.id, nextLevelId, missionsCompletedThisRun, this.activeDailyDate
    );
    this.runScoreElement.textContent = String(result.score);
    this.showMessage(
      `${result.medal}-Medaille!`,
      `Zeit: ${formatTime(result.elapsedSeconds)} · Fliegen: ${result.fliesCollected}/${result.totalFlies} · ` +
        `Treffer: ${result.falls} · Rekord: ${progress.bestScore}` +
        (progress.recordFlags.levelScore ? " · Neuer Level-Highscore!" : "") +
        (progress.recordFlags.levelTime ? " · Neue Level-Bestzeit!" : "") +
        (progress.recordFlags.dailyScore ? " · Neuer Tageslevel-Highscore!" : "") +
        (progress.recordFlags.dailyTime ? " · Neue Tageslevel-Bestzeit!" : "") +
        dailyCompletionText(this.activeDailyDate, previousProgress.lastDailyDate) +
        (progress.newAchievements.length
          ? ` · Neu: ${progress.newAchievements.map(({ name }) => name).join(", ")}`
          : ""),
      false
    );
    this.renderRunResult(result, missionResults, newMissions, previousRecord);
    this.nextLevelId = nextLevelId;
    this.restartButton.style.display = "inline-block";
    this.nextLevelButton.style.display = nextLevelId ? "inline-block" : "none";
    this.levelMenuButton.style.display = "inline-block";
    this.pauseButton.hidden = true;
    this.resetRunButton.hidden = true;
    this.checkpointRetryButton.hidden = true;
    this.updateFullscreenButton();
    this.restartButton.focus();
    this.renderLevelOptions();
    this.renderProgress();
    this.renderMissions();
    this.updateFullscreenButton();
  }

  async toggleFullscreen() {
    if (!supportsFullscreen(this.document)) return;
    try {
      if (this.document.fullscreenElement) await this.document.exitFullscreen();
      else await this.document.documentElement.requestFullscreen();
    } catch {
      // Browsers can deny fullscreen. Keep the current mode and sync the control.
    } finally {
      this.updateFullscreenButton();
    }
  }

  updateFullscreenButton() {
    const supported = supportsFullscreen(this.document);
    const active = Boolean(this.document.fullscreenElement);
    this.fullscreenButton.hidden = !supported || this.state === GameState.READY;
    this.fullscreenButton.textContent = fullscreenButtonLabel(active);
    this.fullscreenButton.setAttribute("aria-pressed", String(active));
  }

  async copyRunResult() {
    if (!this.lastRunSummary) return;
    try {
      const copied = await copyText(this.lastRunSummary, this.window.navigator, this.document);
      this.copyResultButton.textContent = copied ? "Kopiert!" : "Kopieren nicht möglich";
    } catch {
      this.copyResultButton.textContent = "Kopieren nicht möglich";
    }
  }

  renderRunResult(result, missionResults, newMissions, previousRecord) {
    this.lastRunSummary = createRunSummary(this.level.name, result, missionResults);
    this.copyResultButton.hidden = false;
    this.copyResultButton.textContent = "Ergebnis kopieren";
    const rows = [
      ["Fliegen & Combo", result.breakdown.flyScore],
      ["Zeitbonus", result.breakdown.timeBonus],
      ["Alle Fliegen", result.breakdown.collectionBonus],
      ["Levelabschluss", result.breakdown.completionBonus],
      ["Trefferabzug", -result.breakdown.fallPenalty],
    ];
    this.checkpointScreen.classList.add("results");
    this.resultBreakdown.hidden = false;
    this.resultBreakdown.innerHTML = rows.map(([label, value]) =>
      `<p><span>${label}</span><strong>${value > 0 ? "+" : ""}${value}</strong></p>`
    ).join("") + `<p class="result-total"><span>Gesamt</span><strong>${result.score}</strong></p>`;
    const comparison = compareRunWithRecord(result, previousRecord);
    this.resultComparison.hidden = !comparison;
    this.resultComparison.innerHTML = comparison
      ? "<strong>Vergleich zum bisherigen Rekord</strong>" +
        (comparison.score ? `<p class="${comparison.score.improved ? "improved" : "behind"}">Score: ${comparison.score.text}</p>` : "") +
        (comparison.time ? `<p class="${comparison.time.improved ? "improved" : "behind"}">Zeit: ${comparison.time.text}</p>` : "")
      : "";
    const analysis = analyzeRun(result);
    this.resultPerformance.hidden = false;
    this.resultPerformance.innerHTML = [
      ["Sammelquote", `${analysis.collectionPercent}%`],
      ...(result.playedSeconds > result.elapsedSeconds
        ? [["Spielzeit ohne Zeitbonus", formatTime(result.playedSeconds)]] : []),
      ["Beste Combo", `×${analysis.bestCombo}`],
      ...buildSpecialFlySummary(result.specialFlies),
      ["Lauf", analysis.perfect ? "Perfekt 🏆" : analysis.flawless ? "Fehlerfrei ✓" : `${result.falls} Treffer`],
    ].map(([label, value]) => `<p class="${analysis.flawless && label === "Lauf" ? "flawless" : ""}"><span>${label}</span><strong>${value}</strong></p>`).join("");
    const comparedSplits = compareCheckpointSplits(result.checkpointSplits, previousRecord?.bestSplits);
    this.resultSplits.hidden = comparedSplits.length === 0;
    this.resultSplits.innerHTML = comparedSplits.length
      ? `<strong>Checkpoint-Zeiten</strong>${comparedSplits.map((split) =>
          `<p class="${split.improved ? "improved" : ""}"><span>Checkpoint ${split.order}</span><strong>${formatTime(split.elapsedSeconds)}</strong><small>Abschnitt ${formatTime(split.sectionSeconds)} · ${split.comparison}</small></p>`
        ).join("")}`
      : "";
    this.resultMissions.hidden = false;
    this.resultMissions.innerHTML = `<strong>Missionen dieses Laufs</strong>${missionResults.map((mission) =>
      `<p class="${mission.completed ? "completed" : ""}">${mission.completed ? "★" : "☆"} ${mission.label}${newMissions.some(({ id }) => id === mission.id) ? " · Neu!" : ""}</p>`
    ).join("")}`;
    this.resultTips.hidden = false;
    this.resultTips.innerHTML = `<strong>Tipp für den nächsten Lauf</strong>${buildRunImprovementTips(result)
      .map((tip) => `<p>→ ${tip}</p>`).join("")}`;
  }

  startNextLevel() {
    if (!this.nextLevelId) return;
    this.activeDailyDate = null;
    this.selectedLevelId = this.nextLevelId;
    this.progressStore.selectLevel(this.selectedLevelId);
    this.reset();
  }

  restartCurrentLevel() {
    if (this.state !== GameState.PLAYING && this.state !== GameState.PAUSED) return;
    this.reset();
  }

  retryCheckpoint() {
    if (this.state !== GameState.PLAYING && this.state !== GameState.PAUSED) return;
    respawnAtCheckpoint(this.level.player, this.lastSafePosition, this.stats, this.input);
    this.updateHud();
    if (this.state === GameState.PLAYING) {
      this.showMessage("Checkpoint-Neustart", "Zur letzten sicheren Position zurückgesetzt · +1 Treffer");
    }
  }

  returnToLevelSelect() {
    if (this.animationFrameId !== null) {
      this.window.cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    if (this.messageTimeout !== null) {
      this.window.clearTimeout(this.messageTimeout);
      this.messageTimeout = null;
    }
    this.state = GameState.READY;
    this.input.reset();
    this.document.body.classList.remove("game-running");
    this.checkpointScreen.style.display = "none";
    this.checkpointScreen.classList.remove("results");
    this.resultBreakdown.hidden = true;
    this.resultComparison.hidden = true;
    this.resultPerformance.hidden = true;
    this.resultSplits.hidden = true;
    this.resultMissions.hidden = true;
    this.resultTips.hidden = true;
    this.copyResultButton.hidden = true;
    this.lastRunSummary = "";
    this.score.style.display = "none";
    this.pauseButton.hidden = true;
    this.resetRunButton.hidden = true;
    this.checkpointRetryButton.hidden = true;
    this.updateFullscreenButton();
    this.restartButton.style.display = "none";
    this.nextLevelButton.style.display = "none";
    this.levelMenuButton.style.display = "none";
    this.startButton.disabled = false;
    this.startScreen.style.display = "block";
    this.renderLevelOptions();
    this.renderProgress();
    this.renderMissions();
    this.levelSelect.focus();
  }

  togglePause() {
    if (this.state === GameState.PLAYING) {
      this.state = GameState.PAUSED;
      this.input.reset();
      this.pauseButton.textContent = "Fortsetzen";
      this.pauseButton.setAttribute("aria-pressed", "true");
      this.restartButton.style.display = "inline-block";
      this.levelMenuButton.style.display = "inline-block";
      this.showMessage(
        "Pause",
        `${buildPauseSummary(this.level, this.stats)} · ${buildPauseHelp({
          hasCheckpoint: this.level.checkpoints.some(({ claimed }) => claimed),
        })}`,
        false
      );
    } else if (this.state === GameState.PAUSED) {
      this.state = GameState.PLAYING;
      this.previousFrameTime = null;
      this.pauseButton.textContent = "Pause";
      this.pauseButton.setAttribute("aria-pressed", "false");
      this.restartButton.style.display = "none";
      this.levelMenuButton.style.display = "none";
      this.checkpointScreen.style.display = "none";
      this.pauseButton.focus();
    }
  }

  showMessage(title, message, autoHide = true) {
    if (this.messageTimeout !== null) this.window.clearTimeout(this.messageTimeout);
    this.messageTimeout = null;
    this.checkpointTitle.textContent = title;
    this.checkpointMessage.textContent = message;
    this.checkpointScreen.classList.toggle("toast", autoHide);
    this.checkpointScreen.style.display = "block";
    if (autoHide) {
      this.messageTimeout = this.window.setTimeout(() => {
        this.checkpointScreen.style.display = "none";
        this.checkpointScreen.classList.remove("toast");
        this.messageTimeout = null;
      }, 2000);
    }
  }

  drawGround() {
    const tileWidth = 200;
    const firstTileX = Math.floor(this.cameraX / tileWidth) * tileWidth;
    const lastVisibleX = this.cameraX + this.viewport.viewportWidth;
      for (let x = firstTileX; x < lastVisibleX + tileWidth; x += tileWidth) {
      const atlas = this.assets.sprites[this.level.theme.atlas];
      this.ctx.drawImage(
        atlas,
        ...this.level.theme.platformCrop,
        x - this.cameraX,
        this.level.height - GROUND_HEIGHT,
        tileWidth,
        GROUND_HEIGHT
      );
    }
  }

  drawBackground() {
    const background = this.assets.sprites[this.level.theme.background];
    const maxCameraX = Math.max(1, this.level.width - this.viewport.viewportWidth);
    const maxCameraY = Math.max(1, this.level.height - this.viewport.viewportHeight);
    const cover = calculateCoverRect(
      background.width,
      background.height,
      this.viewport.viewportWidth,
      this.viewport.viewportHeight,
      this.cameraX / maxCameraX,
      this.cameraY / maxCameraY
    );
    this.ctx.drawImage(background, cover.x, cover.y, cover.width, cover.height);
    this.ctx.fillStyle = "rgba(20, 20, 24, 0.16)";
    this.ctx.fillRect(0, 0, this.viewport.viewportWidth, this.viewport.viewportHeight);
  }

  draw() {
    const { devicePixelRatio, renderScale } = this.viewport;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.setTransform(devicePixelRatio * renderScale, 0, 0, devicePixelRatio * renderScale, 0, 0);
    this.drawBackground();
    this.ctx.translate(0, -this.cameraY);
    this.drawGround();
    this.level.platforms.forEach((item) =>
      item.draw(this.ctx, this.cameraX, this.assets.sprites, this.level.theme)
    );
    this.level.blockades.forEach((item) =>
      item.draw(this.ctx, this.cameraX, this.assets.sprites, this.level.theme)
    );
    this.level.checkpoints.forEach((item) =>
      item.draw(this.ctx, this.cameraX, this.assets.sprites, this.level.theme)
    );
    this.level.flies.forEach((item) => item.draw(this.ctx, this.cameraX, this.assets.sprites));
    this.level.hazards.forEach((item) => item.draw(this.ctx, this.cameraX, this.assets.sprites));
    this.level.player.draw(this.ctx, this.cameraX, this.assets.sprites);
  }

  animate(timestamp) {
    if (this.previousFrameTime === null) this.previousFrameTime = timestamp;
    const deltaTime = Math.min((timestamp - this.previousFrameTime) / 1000, MAX_FRAME_TIME);
    this.previousFrameTime = timestamp;
    if (this.state === GameState.PLAYING) this.update(deltaTime);
    this.draw();
    this.animationFrameId = this.window.requestAnimationFrame((time) => this.animate(time));
  }
}

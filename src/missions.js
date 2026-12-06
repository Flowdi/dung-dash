import { formatTime } from "./score.js";

export const countLevelMissionStars = (missions, savedIds) => {
  const completed = new Set(Array.isArray(savedIds) ? savedIds : []);
  return missions.filter(({ id }) => completed.has(id)).length;
};

export const countCampaignMissionStars = (levels, records) =>
  levels.reduce((total, { id, missions }) => total + countLevelMissionStars(missions, records?.[id]?.missions), 0);

export const countCampaignMissions = (levels) =>
  levels.reduce((total, { missions }) => total + missions.length, 0);

export const evaluateMissions = (missions, result) => missions.map((mission) => ({
  ...mission,
  completed: mission.type === "time"
    ? result.elapsedSeconds <= mission.target
    : mission.type === "flies"
      ? result.fliesCollected >= mission.target
      : mission.type === "combo"
        ? result.bestCombo >= mission.target
        : mission.type === "score"
          ? result.score >= mission.target
          : false,
}));

export const completedMissionIds = (missions, result) =>
  evaluateMissions(missions, result).filter(({ completed }) => completed).map(({ id }) => id);

export const formatMissionProgress = (mission, stats, projectedScore = stats.score ?? stats.flyScore) => {
  if (mission.type === "flies") return `${stats.fliesCollected}/${mission.target} Fliegen`;
  if (mission.type === "time") return `${formatTime(stats.elapsedSeconds)}/${formatTime(mission.target)}`;
  if (mission.type === "combo") return `×${stats.bestCombo}/×${mission.target}`;
  if (mission.type === "score") return `${projectedScore}/${mission.target} Punkte`;
  return mission.label;
};

export const getMissionProgressState = (mission, stats, projectedScore = stats.score ?? stats.flyScore) => {
  if (mission.type === "time") return stats.elapsedSeconds > mission.target ? "failed" : "active";
  if (mission.type === "flies") return stats.fliesCollected >= mission.target ? "complete" : "active";
  if (mission.type === "combo") return stats.bestCombo >= mission.target ? "complete" : "active";
  if (mission.type === "score") return projectedScore >= mission.target ? "complete" : "active";
  return "active";
};

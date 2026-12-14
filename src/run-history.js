export const resolveReplayLevel = (levels, progress, levelId) =>
  levels.some(({ id }) => id === levelId) &&
  Array.isArray(progress?.unlockedLevels) && progress.unlockedLevels.includes(levelId)
    ? levelId
    : null;

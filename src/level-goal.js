export const describeNextLevelGoal = (level, record) => {
  if (!record) return "Erstes Ziel: Level abschließen";
  const completed = new Set(Array.isArray(record.missions) ? record.missions : []);
  const nextMission = level.missions.find(({ id }) => !completed.has(id));
  if (nextMission) return `Nächstes Ziel: ${nextMission.label}`;
  if (level.flies?.length && (record.bestFlies ?? 0) < level.flies.length) {
    return `Nächstes Ziel: alle ${level.flies.length} Fliegen sammeln`;
  }
  if (record.medal !== "Gold") return "Nächstes Ziel: Goldmedaille holen";
  return "Alle Ziele dieses Levels erreicht";
};

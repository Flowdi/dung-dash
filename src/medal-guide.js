import { GOLD_TIME_LIMIT, SILVER_TIME_LIMIT, silverFlyTarget } from "./score.js";

export const buildMedalRequirements = (totalFlies) => [
  {
    medal: "Gold",
    icon: "🥇",
    requirement: `Alle ${totalFlies} Fliegen · höchstens ${GOLD_TIME_LIMIT} Sekunden · keine Treffer`,
  },
  {
    medal: "Silber",
    icon: "🥈",
    requirement: `Mindestens ${silverFlyTarget(totalFlies)} Fliegen · höchstens ${SILVER_TIME_LIMIT} Sekunden`,
  },
  {
    medal: "Bronze",
    icon: "🥉",
    requirement: "Level erfolgreich abschließen",
  },
];

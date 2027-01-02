import { GOLD_TIME_LIMIT, SILVER_TIME_LIMIT, silverFlyTarget } from "./score.js";

export const buildMedalRequirements = (totalFlies) => [
  {
    medal: "Gold",
    icon: "🥇",
    requirement: [totalFlies > 0 ? `Alle ${totalFlies} Fliegen` : null,
      `höchstens ${GOLD_TIME_LIMIT} Sekunden`, "keine Treffer"].filter(Boolean).join(" · "),
  },
  {
    medal: "Silber",
    icon: "🥈",
    requirement: [totalFlies > 0 ? `Mindestens ${silverFlyTarget(totalFlies)} Fliegen` : null,
      `höchstens ${SILVER_TIME_LIMIT} Sekunden`].filter(Boolean).join(" · "),
  },
  {
    medal: "Bronze",
    icon: "🥉",
    requirement: "Level erfolgreich abschließen",
  },
];

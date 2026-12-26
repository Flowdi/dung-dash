import { WORLD_HEIGHT } from "./config.js";

export const buildLevelPreview = (level) => [
  ["Route", level.mode === "vertical" ? "Vertikal" : "Horizontal"],
  ["Größe", `${level.width.toLocaleString("de-DE")} × ${(level.height ?? WORLD_HEIGHT).toLocaleString("de-DE")}`],
  ["Fliegen", level.flies.length],
  ["Checkpoints", level.checkpoints.length],
  ["Gefahren", level.hazards?.length ?? 0],
];

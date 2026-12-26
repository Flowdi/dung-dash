import { Blockade, CheckPoint, Fly, Platform, Player } from "./entities.js";
import { getLevelDefinition } from "./levels.js";
import { Hazard } from "./hazards.js";
import { GROUND_HEIGHT, WORLD_HEIGHT } from "./config.js";

export const createLevel = (levelId) => {
  const definition = getLevelDefinition(levelId);
  const height = definition.height ?? WORLD_HEIGHT;
  return {
    id: definition.id,
    name: definition.name,
    width: definition.width,
    height,
    mode: definition.mode ?? "horizontal",
    spawn: { ...definition.spawn },
    theme: definition.theme,
    missions: definition.missions,
    player: new Player(definition.spawn, {
      worldWidth: definition.width,
      groundY: height - GROUND_HEIGHT,
    }),
    platforms: definition.platforms.map(([x, y, type = "normal", options = {}]) =>
      new Platform(x, y, type, options)
    ),
    blockades: (definition.blockades ?? []).map(([x, y]) => new Blockade(x, y)),
    flies: definition.flies.map(([x, y, type = "normal"]) => new Fly(x, y, type)),
    checkpoints: definition.checkpoints.map(([x, y, order]) => new CheckPoint(x, y, order)),
    hazards: (definition.hazards ?? []).map(([x, y, type, options = {}]) =>
      new Hazard(x, y, type, options)
    ),
  };
};

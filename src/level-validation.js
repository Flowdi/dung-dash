import { BLOCKADE_HEIGHT, BLOCKADE_WIDTH, GROUND_HEIGHT, WORLD_HEIGHT } from "./config.js";

const PLATFORM_TYPES = new Set([
  undefined, "normal", "bounce", "fragile", "moving-x", "moving-y",
  "timed", "conveyor-left", "conveyor-right", "one-way",
]);
const MISSION_TYPES = new Set(["time", "flies", "combo", "score"]);
const FLY_TYPES = new Set([undefined, "normal", "gold", "time"]);
const HAZARD_TYPES = new Set(["brush", "water"]);
const validOptions = (options = {}, positive = [], nonnegative = []) =>
  positive.every((key) => options[key] === undefined || (Number.isFinite(options[key]) && options[key] > 0)) &&
  nonnegative.every((key) => options[key] === undefined || (Number.isFinite(options[key]) && options[key] >= 0));

const assertPointInLevel = (level, point, label) => {
  const [x, y] = point;
  const height = level.height ?? WORLD_HEIGHT;
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > level.width || y < 0 || y > height) {
    throw new Error(`${label} liegt außerhalb des Levels: ${level.id}`);
  }
};

export const validateLevelDefinitions = (levels) => {
  if (!Array.isArray(levels) || !levels.length) throw new Error("Die Kampagne benötigt mindestens ein Level.");
  const ids = new Set();
  for (const level of levels) {
    if (!level || typeof level !== "object" || Array.isArray(level)) {
      throw new Error("Ungültige Leveldefinition.");
    }
    if (typeof level.id !== "string" || !level.id.trim() || ids.has(level.id)) {
      throw new Error(`Ungültige oder doppelte Level-ID: ${level.id}`);
    }
    ids.add(level.id);
    if (level.description !== undefined && (typeof level.description !== "string" || !level.description.trim())) {
      throw new Error(`Ungültiger Levelbeschreibung: ${level.id}`);
    }
    if (level.name !== undefined && (typeof level.name !== "string" || !level.name.trim())) {
      throw new Error(`Ungültiger Levelname: ${level.id}`);
    }
    if (level.mode !== undefined && level.mode !== "horizontal" && level.mode !== "vertical") {
      throw new Error(`Unbekannte Levelrichtung: ${level.id}`);
    }
    const height = level.height ?? WORLD_HEIGHT;
    if (!Number.isFinite(level.width) || level.width <= 0 || !Number.isFinite(height) || height <= 0) {
      throw new Error(`Ungültige Levelgröße: ${level.id}`);
    }
    if (height <= GROUND_HEIGHT) {
      throw new Error(`Kein Spielraum oberhalb des Bodens: ${level.id}`);
    }
    if (!Number.isInteger(level.difficulty) || level.difficulty < 1 || level.difficulty > 5) {
      throw new Error(`Ungültiger Schwierigkeitsgrad: ${level.id}`);
    }
    if (![level.theme?.background, level.theme?.atlas].every((asset) =>
      typeof asset === "string" && asset.trim())) {
      throw new Error(`Unvollständiges Levelthema: ${level.id}`);
    }
    for (const key of ["platformCrop", "toiletCrop"]) {
      const crop = level.theme[key];
      if (crop === undefined) continue;
      if (!Array.isArray(crop) || crop.length !== 4 || Array.from(crop).some((value, index) =>
        !Number.isFinite(value) || (index < 2 ? value < 0 : value <= 0))) {
        throw new Error(`Ungültiger Grafikausschnitt (${key}): ${level.id}`);
      }
    }
    if (!Array.isArray(level.missions) || level.missions.length !== 3) {
      throw new Error(`Jedes Level benötigt drei Missionen: ${level.id}`);
    }
    const missionIds = new Set(Array.from(level.missions, (mission) => mission?.id));
    if (level.missions.some((mission) => mission?.label !== undefined &&
      (typeof mission.label !== "string" || !mission.label.trim()))) {
      throw new Error(`Ungültige Missionsbeschreibung: ${level.id}`);
    }
    if (missionIds.size !== level.missions.length || missionIds.has(undefined) || level.missions.some((mission) =>
      typeof mission?.id !== "string" || !mission.id.trim() || !MISSION_TYPES.has(mission.type) ||
      !Number.isFinite(mission.target) || mission.target <= 0 ||
      (mission.type !== "time" && !Number.isInteger(mission.target))
    )) {
      throw new Error(`Ungültige Missionen: ${level.id}`);
    }
    const groups = {
      platforms: level.platforms,
      flies: level.flies,
      checkpoints: level.checkpoints,
      blockades: level.blockades ?? [],
      hazards: level.hazards ?? [],
    };
    for (const [group, entries] of Object.entries(groups)) {
      if (!Array.isArray(entries) || Array.from(entries).some((entry) => !Array.isArray(entry) || entry.length < 2)) {
        throw new Error(`Ungültige Objektliste (${group}): ${level.id}`);
      }
    }
    if (level.platforms.some((platform) => !PLATFORM_TYPES.has(platform[2]))) {
      throw new Error(`Unbekannter Plattformtyp: ${level.id}`);
    }
    if (level.flies.some((fly) => !FLY_TYPES.has(fly[2]))) {
      throw new Error(`Unbekannter Fliegentyp: ${level.id}`);
    }
    if ((level.hazards ?? []).some((hazard) => !HAZARD_TYPES.has(hazard[2]))) {
      throw new Error(`Unbekannter Gefahrentyp: ${level.id}`);
    }
    assertPointInLevel(level, [level.spawn?.x, level.spawn?.y], "Spawnpunkt");
    level.platforms.forEach((point) => assertPointInLevel(level, point, "Plattform"));
    for (const [x, y] of level.blockades ?? []) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || x <= -BLOCKADE_WIDTH || x >= level.width ||
          y <= -BLOCKADE_HEIGHT || y >= (level.height ?? WORLD_HEIGHT)) {
        throw new Error(`Hindernis liegt außerhalb des Levels: ${level.id}`);
      }
    }
    level.flies.forEach((point) => assertPointInLevel(level, point, "Fliege"));
    level.checkpoints.forEach((point) => assertPointInLevel(level, point, "Checkpoint"));
    (level.hazards ?? []).forEach((point) => assertPointInLevel(level, point, "Gefahr"));
    for (const [label, entries] of [["Plattform", level.platforms], ["Gefahr", level.hazards ?? []]]) {
      if (entries.some(([, , , options]) => options !== undefined &&
        (!options || typeof options !== "object" || Array.isArray(options)))) {
        throw new Error(`Ungültige Optionen für ${label}: ${level.id}`);
      }
    }
    if (level.platforms.some(([, , type, options]) => (type === "moving-x" || type === "moving-y") &&
      !validOptions(options, ["range", "speed"], ["phase"]))) {
      throw new Error(`Ungültige Bewegungsparameter: ${level.id}`);
    }
    if (level.platforms.some(([, , type, options]) => (type === "timed") && !validOptions(options, ["activeDuration", "inactiveDuration"], ["phase"]))) {
      throw new Error(`Ungültiger Plattform-Zeitzyklus: ${level.id}`);
    }
    if (level.platforms.some(([, , type, options]) => (type === "fragile") && !validOptions(options, ["respawnDuration"], ["breakDelay"]))) {
      throw new Error(`Ungültige Bruchplattform-Zeiten: ${level.id}`);
    }
    if (level.platforms.some(([, , type, options]) => (type === "conveyor-left" || type === "conveyor-right") && !validOptions(options, ["surfaceSpeed"], []))) {
      throw new Error(`Ungültige Förderband-Geschwindigkeit: ${level.id}`);
    }
    if ((level.hazards ?? []).some(([, , type, options]) => !validOptions(options, ["width", "height", ...(type === "water" ? ["activeDuration", "inactiveDuration"] : [])], ["phase"]))) {
      throw new Error(`Ungültige Gefahrenparameter: ${level.id}`);
    }
    if (!level.checkpoints.length) throw new Error(`Level benötigt einen Ziel-Checkpoint: ${level.id}`);
    const checkpointOrders = level.checkpoints.map((checkpoint) => checkpoint[2]);
    if (checkpointOrders.some((order, index) => order !== index + 1)) {
      throw new Error(`Checkpoint-Reihenfolge ist ungültig: ${level.id}`);
    }
  }
  return levels;
};

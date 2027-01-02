const GROUPS = {
  normal: { label: "Fest", effect: "solide" },
  "one-way": { label: "Einweg", effect: "von unten durchspringbar" },
  bounce: { label: "Sprung", effect: "katapultiert" },
  fragile: { label: "Brüchig", effect: "kehrt zurück" },
  moving: { label: "Beweglich", effect: "fährt eine Route" },
  timed: { label: "Zeit", effect: "verschwindet" },
  conveyor: { label: "Förderband", effect: "schiebt seitlich" },
};

const groupType = (type = "normal") => {
  if (type === "moving-x" || type === "moving-y") return "moving";
  if (type === "conveyor-left" || type === "conveyor-right") return "conveyor";
  return Object.hasOwn(GROUPS, type) ? type : null;
};

export const buildPlatformBreakdown = (platforms = []) => {
  const counts = Object.fromEntries(Object.keys(GROUPS).map((type) => [type, 0]));
  platforms.forEach((platform) => {
    if (!Array.isArray(platform)) return;
    const type = groupType(platform[2]);
    if (type) counts[type] += 1;
  });
  return Object.entries(GROUPS)
    .filter(([type]) => counts[type] > 0)
    .map(([type, details]) => ({ type, count: counts[type], ...details }));
};

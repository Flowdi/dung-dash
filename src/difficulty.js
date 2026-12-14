const LABELS = ["Einfach", "Normal", "Anspruchsvoll", "Schwer", "Extrem"];

export const formatDifficulty = (difficulty) => {
  if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > LABELS.length) return "Unbekannt";
  return `${LABELS[difficulty - 1]} ${"●".repeat(difficulty)}${"○".repeat(LABELS.length - difficulty)}`;
};

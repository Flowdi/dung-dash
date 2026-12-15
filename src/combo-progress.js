import { COMBO_WINDOW } from "./score.js";

export const calculateComboProgress = (remaining) => ({
  active: remaining > 0,
  percent: remaining > 0 ? Math.max(1, Math.round(Math.min(1, remaining / COMBO_WINDOW) * 100)) : 0,
});

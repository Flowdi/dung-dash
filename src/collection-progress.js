import { calculateBestCollection } from "./collection-mastery.js";

export const calculateCollectionProgress = (collected, total) => {
  if (total <= 0) return { percent: 100, complete: true };
  const { percent, complete } = calculateBestCollection(collected, total);
  return { percent, complete };
};

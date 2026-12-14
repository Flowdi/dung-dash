const clamp = (value) => Math.max(0, Math.min(1, value));

export const calculateRouteProgress = (level) => {
  const goal = level.checkpoints.reduce((last, checkpoint) =>
    !last || checkpoint.order > last.order ? checkpoint : last, null)?.position;
  if (!goal) return 0;
  const start = level.spawn;
  const current = level.player.position;
  const vertical = level.mode === "vertical";
  const distance = vertical ? start.y - goal.y : goal.x - start.x;
  const travelled = vertical ? start.y - current.y : current.x - start.x;
  return distance === 0 ? 0 : Math.round(clamp(travelled / distance) * 100);
};

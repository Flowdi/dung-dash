export const buildRecordBadges = (flags = {}) => [
  ...(flags?.score === true ? ["Score-PB"] : []),
  ...(flags?.time === true ? ["Zeit-PB"] : []),
];

export const buildDailyRecordBadges = (flags = {}) => [
  ...(flags?.score === true ? ["Tages-Score-PB"] : []),
  ...(flags?.time === true ? ["Tages-Zeit-PB"] : []),
];

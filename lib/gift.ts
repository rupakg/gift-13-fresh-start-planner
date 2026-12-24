// Per-app: set the gift number (from series-config.json). Everything else derives from config.
import config from "./series-config";

export const GIFT_NUMBER = 13;

export const gift = config.gifts.find((g) => g.n === GIFT_NUMBER)!;
export { config };

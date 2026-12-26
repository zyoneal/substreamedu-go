/** The prices of the site, in dollars (HomePricingSection shows the same ones). */
export const MONTH = 10;
export const LIFETIME = 100;
export const LIFETIME_BEFORE = 156;
export const DISCOUNT = Math.round((1 - LIFETIME / LIFETIME_BEFORE) * 100);

/** The slider goes up to a year. */
export const MOST_MONTHS = 12;
/** As many monthly blocks weigh as much as the one for life. */
export const EQUAL_MONTHS = LIFETIME / MONTH;

const parseEnvFlag = (value: string | undefined, defaultValue: boolean): boolean => {
  if (value === undefined || value === '') {
    return defaultValue;
  }
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') {
    return true;
  }
  if (normalized === 'false' || normalized === '0' || normalized === 'no') {
    return false;
  }
  return defaultValue;
};

/**
 * Controls whether paid pricing plans ($0 / $10 / $100) are shown in the UI.
 * Default: false (Open Beta — everything is free).
 * Set REACT_APP_ENABLE_PRICING=true to re-enable paid plans UI.
 */
export const isPricingEnabled = (): boolean =>
  parseEnvFlag(process.env.REACT_APP_ENABLE_PRICING, false);

/**
 * Controls whether client-side guest and free-tier usage limits are enforced.
 * Default: false (Open Beta — unlimited usage).
 * Set REACT_APP_ENFORCE_USAGE_LIMITS=true to re-enable usage caps.
 */
export const isUsageLimitsEnabled = (): boolean =>
  parseEnvFlag(process.env.REACT_APP_ENFORCE_USAGE_LIMITS, false);

/**
 * Controls whether the Voice Recall speaking drill mode is shown on /learning (Spec 130).
 * Default: false until validated in staging/prod.
 * Set REACT_APP_ENABLE_VOICE_RECALL=true to enable.
 */
export const isVoiceRecallEnabled = (): boolean =>
  parseEnvFlag(process.env.REACT_APP_ENABLE_VOICE_RECALL, false);

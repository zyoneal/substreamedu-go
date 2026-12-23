export type Intro = 'promo' | 'phrase';
const key = 'substreamedu_first_lesson_v1';
const week = 7 * 86400000;

export function currentPilot(): Intro | null {
  try {
    const entry = JSON.parse(localStorage.getItem(key) || 'null');
    if ((entry?.variant === 'promo' || entry?.variant === 'phrase') &&
        Number.isFinite(entry.until) && entry.until > Date.now()) return entry.variant;
  } catch {
    // No stable assignment without browser storage.
  }
  return null;
}

export function chooseIntro(search: string, signedIn: boolean): Intro {
  if (signedIn) return 'promo';
  const active = currentPilot();
  if (active) return active;
  const requested = new URLSearchParams(search).get('intro');
  if (requested !== 'pilot') return requested === 'phrase' ? 'phrase' : 'promo';
  const variant = Math.random() < 0.5 ? 'promo' : 'phrase';
  try {
    localStorage.setItem(key, JSON.stringify({ variant, until: Date.now() + week }));
    return currentPilot() || 'promo';
  } catch {
    return 'promo';
  }
}

import { MEANINGS } from '../HomePage/scene/phrases';
import type { World } from '../HomePage/scene/timeline.logic';
import { getLocaleMessages, HomeLocale } from '../../locales/homeTranslations';
import { sesameFor } from '../LoginPage/openSesame';
import { createSpring, stepSpring } from './spring';
import { crumbleAt, dawn, OPEN_SECONDS, openAt, readingView } from './stage';

const world = (value: number): World => {
  const rgb = [value, value, value] as const;
  return [rgb, rgb, rgb, [1, 0, 0]];
};

describe('phrase stage', () => {
  it('keeps the projected sides narrower than the gaps between letters at both pointer extremes', () => {
    for (const x of [-1, 1]) {
      const view = readingView(0.116, x, 0);
      expect(view.depth).toBeGreaterThan(0);
      expect(view.depth * Math.abs(Math.sin(view.angle))).toBeLessThan(0.1 / 14);
      expect(view.elevation).toBeGreaterThan(0);
      expect(readingView(0.4, x, 0).depth).toBeGreaterThan(view.depth);
      expect(readingView(0.116, x, 1)).toMatchObject({ angle: 0, elevation: 0, zoom: 1 });
    }
  });

  it('lands exactly on the target even with slow frames', () => {
    const spring = createSpring(1, 34, 10.5);
    spring.target = 0;
    for (let i = 0; i < 80; i += 1) stepSpring(spring, 0.05);
    expect(spring.value).toBe(0);
    spring.target = 0.5;
    stepSpring(spring, 0.016, true);
    expect(spring.value).toBe(0.5);
  });

  it('breaks the phrase once and makes it whole again', () => {
    expect(crumbleAt(0)).toBe(0);
    expect(crumbleAt(0.25)).toBeCloseTo(0.5);
    expect(crumbleAt(2)).toBe(0);
    expect(crumbleAt(Infinity)).toBe(0);
  });

  it('opens the doors within the wait of the page', () => {
    expect(openAt(0)).toEqual({ zoom: 1, light: 0 });
    expect(openAt(0.3).zoom).toBe(1);
    expect(openAt(OPEN_SECONDS)).toEqual({ zoom: 70, light: 1 });
  });

  it('lights the room through its accent colour', () => {
    expect(dawn(world(0), world(1), 0)[0]).toEqual([0, 0, 0]);
    expect(dawn(world(0), world(1), 0.5)[0]).toEqual([1, 0, 0]);
    expect(dawn(world(0), world(1), 1)[0]).toEqual([1, 1, 1]);
  });
});

describe('sign-in page languages', () => {
  it.each(Object.keys(MEANINGS).filter(locale => locale !== 'en') as HomeLocale[])('%s has its own phrase and texts', locale => {
    expect(sesameFor(locale)).not.toBe(sesameFor('en'));
    const own = getLocaleMessages(locale);
    const english = getLocaleMessages('en');
    ['login.title', 'login.lead', 'emailPlaceholder', 'signInButton', 'enterEmailCode', 'invalidOtp', 'resendCode']
      .forEach(id => expect(own[id]).not.toBe(english[id]));
  });
});

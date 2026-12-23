import { chooseIntro, currentPilot } from './firstLesson';
import { AnalyticsService } from './AnalyticsService';
import { axiosService } from './AxiosService';

jest.mock('./AxiosService', () => ({ axiosService: { post: jest.fn() } }));

beforeEach(() => {
  localStorage.clear();
  jest.clearAllMocks();
});
afterEach(() => jest.restoreAllMocks());

it('keeps previews, ordinary traffic and signed-in visitors out of the pilot', () => {
  expect(chooseIntro('', false)).toBe('promo');
  expect(chooseIntro('?intro=phrase', false)).toBe('phrase');
  expect(chooseIntro('?intro=pilot', true)).toBe('promo');
  AnalyticsService.init();
  expect(currentPilot()).toBeNull();
  expect(axiosService.post).not.toHaveBeenCalled();
});

it.each([[0.1, 'promo'], [0.9, 'phrase']] as const)('pins a random assignment and expires it after a week (%s)', (sample, variant) => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(100000);
  jest.spyOn(Math, 'random').mockReturnValueOnce(sample);
  expect(chooseIntro('?intro=pilot', false)).toBe(variant);
  expect(chooseIntro('', false)).toBe(variant);
  expect(chooseIntro('?intro=pilot', false)).toBe(variant);
  AnalyticsService.init();
  expect(axiosService.post).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
    event: 'first_lesson', properties: expect.objectContaining({ status: 'visit', format: variant }),
  }));
  clock.mockReturnValue(100000 + 7 * 86400000);
  expect(currentPilot()).toBeNull();
});

it('does not enrol browsers without persistent storage', () => {
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  expect(chooseIntro('?intro=pilot', false)).toBe('promo');
  expect(currentPilot()).toBeNull();
});

import { Exit, journeyView, leave, startJourney, stepJourney } from './journey';

const arrive = () => {
  const journey = startJourney();
  stepJourney(journey, 0, true);
  stepJourney(journey, 5, false);
  return journey;
};

describe('journey between two rooms', () => {
  it('gathers the first phrase as soon as it is carved', () => {
    const journey = startJourney();
    expect(stepJourney(journey, 1, false)).toBe(false);
    expect(journeyView(journey).cover).toBe(1);
    expect(stepJourney(journey, 0.1, true)).toBe(true);
    expect(journey.phase).toBe('arriving');
  });

  it.each<Exit>(['door', 'dust', 'step'])('replaces the phrase only behind the plain colour (%s)', exit => {
    const journey = arrive();
    leave(journey, exit);
    let swaps = 0;
    for (let i = 0; i < 200; i += 1) {
      if (stepJourney(journey, 1 / 60, true)) {
        swaps += 1;
        expect(journeyView(journey).cover).toBe(1);
      }
    }
    expect(swaps).toBe(1);
    expect(journeyView(journey)).toEqual({ zoom: 1, erosion: 0, cover: 0 });
  });

  it('waits in the plain colour while the next phrase is not ready', () => {
    const journey = arrive();
    leave(journey, 'door');
    for (let i = 0; i < 200; i += 1) expect(stepJourney(journey, 1 / 60, false)).toBe(false);
    expect(journey.phase).toBe('away');
    leave(journey, 'dust');
    expect(journey.exit).toBe('door');
  });

  it('changes the phrase at once without motion', () => {
    const journey = arrive();
    leave(journey, 'door');
    expect(stepJourney(journey, 0, true, true)).toBe(true);
    expect(journey.phase).toBe('here');
  });
});

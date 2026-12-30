import { carve, composePair, composeWord } from './compose';

describe('carving saved words', () => {
  it('keeps the first sense in capitals', () => {
    expect(carve('to notice; to observe (formal)', 'en')).toBe('TO NOTICE');
    expect(carve('«ні пуху ні пера!»', 'uk')).toBe('НІ ПУХУ НІ ПЕРА');
    expect(carve('istemek', 'tr')).toBe('İSTEMEK');
    expect(carve(' … ', 'en')).toBe('');
  });

  it('gives two single words one low row of the same height', () => {
    const pair = composePair('acknowledge', 'визнавати', 'uk');
    expect(pair?.front).toEqual(['ACKNOWLEDGE', '']);
    expect(pair?.side).toEqual(['ВИЗНАВАТИ', '']);
    expect(pair?.height).toBeLessThan(0.5);
  });

  it('fits the longer word intact, whichever face it is on', () => {
    const pair = composePair('funding', 'финансирование', 'ru');
    expect(pair?.side).toEqual(['ФИНАНСИРОВАНИЕ', '']);
    // A capital should be at most about twice as tall as the space it occupies.
    expect(pair!.height * 14).toBeLessThanOrEqual(2.2);
    expect(pair!.height).toBeGreaterThan(0.1);
    expect(composePair('финансирование', 'funding', 'en')?.height).toBe(pair!.height);
    expect(composeWord('responsibility')?.height).toBe(pair!.height);
    expect(composePair('odd', 'дивний', 'uk')!.height).toBeGreaterThan(pair!.height * 2);
  });

  it('fits two even rows using the longest line on either face', () => {
    const pair = composePair('take into account', 'брати до уваги', 'uk');
    expect(pair?.front).toEqual(['TAKE INTO', 'ACCOUNT']);
    expect(pair?.side).toEqual(['БРАТИ', 'ДО УВАГИ']);
    expect(pair!.height).toBeGreaterThan(0.3);
    expect(pair!.height).toBeLessThan(0.5);
  });

  it('refuses what cannot be read or tested', () => {
    expect(composePair('The meeting was postponed until further notice', 'Зустріч перенесли до подальшого повідомлення', 'uk')).toBeNull();
    expect(composePair('OK', 'ok', 'uk')).toBeNull();
    expect(composePair('word', '...', 'uk')).toBeNull();
  });
});

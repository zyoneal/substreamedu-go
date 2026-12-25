import { carve, composePair } from './compose';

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

  it('splits long phrases into two even rows', () => {
    expect(composePair('take into account', 'брати до уваги', 'uk')).toEqual({
      front: ['TAKE INTO', 'ACCOUNT'], side: ['БРАТИ', 'ДО УВАГИ'], height: 1,
    });
  });

  it('refuses what cannot be read or tested', () => {
    expect(composePair('The meeting was postponed until further notice', 'Зустріч перенесли до подальшого повідомлення', 'uk')).toBeNull();
    expect(composePair('OK', 'ok', 'uk')).toBeNull();
    expect(composePair('word', '...', 'uk')).toBeNull();
  });
});

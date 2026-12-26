import React from 'react';
import { render } from '@testing-library/react';
import { PhraseBar } from './PhraseBar';

describe('the text on the bar', () => {
  // The text takes two lines at 24px and less, three lines above.
  beforeEach(() => {
    jest.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(60);
    jest.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      const size = parseFloat(this.parentElement!.style.getPropertyValue('--size') || '32');
      return this.textContent!.length < 20 ? size : size * (size > 24 ? 3 : 2) * 1.2;
    });
  });
  afterEach(() => jest.restoreAllMocks());

  const sizes = (phrase: string, back = '') => {
    const { container } = render(
      <PhraseBar face={back ? 'back' : 'front'} off={false} text="" phrase={phrase} size={32} back={back}><p className="currentSubtitle">{phrase}</p></PhraseBar>);
    return ['.front', '.back'].map(side => container.querySelector<HTMLElement>(side)!.style.getPropertyValue('--size'));
  };

  it('becomes smaller until all of it is seen', () => {
    expect(sizes('Take your time.')).toEqual(['', '']);
    expect(sizes('A phrase that does not fit at this size')).toEqual(['24px', '']);
  });

  it('is fitted for each side: a translation can be longer than its phrase', () => {
    expect(sizes('Take your time.', 'Не поспішайте, у нас попереду ще цілий день')).toEqual(['', '24px']);
  });
});

import React from 'react';
import { render } from '@testing-library/react';
import { PhraseBar } from './PhraseBar';

describe('the text on the bar', () => {
  const height = (name: 'scrollHeight' | 'clientHeight', value: number) =>
    jest.spyOn(HTMLElement.prototype, name, 'get').mockReturnValue(value);
  const isLong = (phrase: string) => {
    const { container } = render(
      <PhraseBar face="front" off={false} text="" phrase={phrase} size={20} back=""><p className="currentSubtitle">{phrase}</p></PhraseBar>);
    return container.querySelector('[data-face]')!.getAttribute('data-long');
  };
  afterEach(() => jest.restoreAllMocks());

  it('scrolls only when it does not fit, not when letters stand out of the line', () => {
    height('clientHeight', 70);
    const content = height('scrollHeight', 74);
    expect(isLong('Take your time.')).toBe('false');
    content.mockReturnValue(110);
    expect(isLong('A very long phrase')).toBe('true');
  });
});

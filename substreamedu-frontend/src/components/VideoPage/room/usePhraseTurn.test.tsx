import React from 'react';
import { act, fireEvent, screen } from '@testing-library/react';
import { render } from '../../../testUtils/intl';
import { SubtitleService } from '../../../services/SubtitleService';
import { usePhraseTurn } from './usePhraseTurn';

jest.mock('../../../services/SubtitleService', () => ({ SubtitleService: { getTranslationProd: jest.fn() } }));
const translate = SubtitleService.getTranslationProd as jest.Mock;

const onAsk = jest.fn();
const onNoLanguage = jest.fn();
const onFail = jest.fn();

function Bar({ phrase, language = 'uk' }: { phrase: string; language?: string | null }) {
  const { turned, busy, back, turn } = usePhraseTurn({
    phrase, fluentLanguage: language, learningLanguage: 'en', resourceName: () => 'yt:1', extendedContext: () => undefined, onAsk, onNoLanguage, onFail,
  });
  return <button type="button" onClick={turn}>{turned ? back : busy ? 'busy' : phrase}</button>;
}
const press = async () => { await act(async () => { fireEvent.click(screen.getByRole('button')); }); };

describe('the other side of the phrase', () => {
  beforeEach(() => { jest.clearAllMocks(); translate.mockResolvedValue({ translation: 'Не поспішай.' }); });

  it('is asked for once, turns back and starts over with the next phrase', async () => {
    const { rerender } = render(<Bar phrase="Take your time." />);
    await press();
    expect(onAsk).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Не поспішай.')).toBeInTheDocument();
    await press();
    expect(screen.getByText('Take your time.')).toBeInTheDocument();
    await press();
    expect(translate).toHaveBeenCalledTimes(1);

    rerender(<Bar phrase="Break a leg!" />);
    expect(screen.getByText('Break a leg!')).toBeInTheDocument();
  });

  it('does not put a late translation on another phrase', async () => {
    let answer: (value: { translation: string }) => void = () => {};
    translate.mockReturnValue(new Promise(resolve => { answer = resolve; }));
    const { rerender } = render(<Bar phrase="Take your time." />);
    await press();
    expect(screen.getByText('busy')).toBeInTheDocument();
    rerender(<Bar phrase="Break a leg!" />);
    await act(async () => { answer({ translation: 'Не поспішай.' }); });
    expect(screen.getByText('Break a leg!')).toBeInTheDocument();
  });

  it('says what went wrong and does not turn', async () => {
    translate.mockRejectedValueOnce(new Error('500'));
    render(<Bar phrase="Take your time." />, 'uk');
    await press();
    expect(onFail).toHaveBeenCalledWith('Переклад не завантажився. Спробуйте ще раз.');
    translate.mockResolvedValueOnce({ translation: 'You have reached the free limit' });
    await press();
    expect(onFail).toHaveBeenLastCalledWith('You have reached the free limit');
    translate.mockRejectedValueOnce(new Error('GUEST_LIMIT_REACHED'));
    await press();
    expect(onFail).toHaveBeenCalledTimes(2);
    translate.mockRejectedValueOnce({ response: { status: 429, data: { code: 'guest_quota_exceeded' } } });
    await press();
    expect(onFail).toHaveBeenLastCalledWith('Переклади для гостей на сьогодні вичерпано. Увійдіть, щоб продовжити.');
    expect(screen.getByText('Take your time.')).toBeInTheDocument();
  });

  it('asks for the language first', async () => {
    render(<Bar phrase="Take your time." language={null} />);
    await press();
    expect(onNoLanguage).toHaveBeenCalled();
    expect(translate).not.toHaveBeenCalled();
  });
});

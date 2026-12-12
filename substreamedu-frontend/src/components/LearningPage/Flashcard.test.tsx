import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import Flashcard from './Flashcard';

jest.mock('lucide-react/dist/esm/icons/volume-2', () => () => <span data-testid="icon-volume-2" />);

const defaultProps = {
  word: 'self-conscious',
  transcription: "[,self'kɒnʃəs]",
  definition: 'embarrassed or awkward',
  translatedText: 'застенчивый',
  context: "Oh, she's self-conscious.",
  revealLevel: 1 as const,
  onRevealNext: jest.fn(),
  onPlayPronunciation: jest.fn(),
  onWordClick: jest.fn(),
};

const renderFlashcard = (props = {}) => {
  return render(
    <IntlProvider locale="en" messages={{}}>
      <Flashcard {...defaultProps} {...props} />
    </IntlProvider>
  );
};

describe('Flashcard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders word, unified phonetic audio pill, context and definition when revealed', () => {
    renderFlashcard();
    expect(screen.getByRole('heading', { level: 1, name: 'self-conscious' })).toBeInTheDocument();
    const audioBtn = screen.getByRole('button', { name: 'Listen to pronunciation' });
    expect(audioBtn).toBeInTheDocument();
    expect(screen.getByText(/\[,self'kɒnʃəs\]/)).toBeInTheDocument();
    expect(audioBtn).toContainElement(screen.getByText(/\[,self'kɒnʃəs\]/));
    expect(screen.getByText(/embarrassed or awkward \(застенчивый\)/)).toBeInTheDocument();
  });

  it('triggers pronunciation without revealing the card when clicking the phonetic pill', () => {
    const onPlayPronunciation = jest.fn();
    const onRevealNext = jest.fn();
    renderFlashcard({ revealLevel: 0, onPlayPronunciation, onRevealNext });

    fireEvent.click(screen.getByRole('button', { name: 'Listen to pronunciation' }));
    expect(onPlayPronunciation).toHaveBeenCalledTimes(1);
    expect(onRevealNext).not.toHaveBeenCalled();
  });

  it('triggers onWordClick without revealing the card when clicking headword or highlighted context term', () => {
    const onWordClick = jest.fn();
    const onRevealNext = jest.fn();
    renderFlashcard({
      word: "How's it hanging",
      context: '"How\'s it hanging, Harry?"',
      revealLevel: 0,
      onWordClick,
      onRevealNext,
    });

    const wordButtons = screen.getAllByRole('button', { name: "How's it hanging" });
    fireEvent.click(wordButtons[0]);
    expect(onWordClick).toHaveBeenCalledTimes(1);
    expect(onRevealNext).not.toHaveBeenCalled();

    fireEvent.click(wordButtons[1]);
    expect(onWordClick).toHaveBeenCalledTimes(2);
    expect(onRevealNext).not.toHaveBeenCalled();
  });

  it('renders icon-only audio button cleanly when transcription is absent', () => {
    renderFlashcard({ transcription: '' });
    const audioBtn = screen.getByRole('button', { name: 'Listen to pronunciation' });
    expect(audioBtn).toBeInTheDocument();
    expect(screen.getByTestId('icon-volume-2')).toBeInTheDocument();
    expect(audioBtn.textContent).toBe('');
  });

  it('renders image when a valid imageUrl is provided', () => {
    const { container } = renderFlashcard({ imageUrl: 'https://example.com/test.jpg' });
    const img = container.querySelector('img');
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute('src', 'https://example.com/test.jpg');
  });

  it('suppresses and unmounts image from the UI when image loading fails (onError)', () => {
    const { container } = renderFlashcard({ imageUrl: 'https://example.com/broken.jpg' });
    const img = container.querySelector('img');
    expect(img).toBeInTheDocument();

    // Trigger image error
    fireEvent.error(img!);

    // Image and its container must be removed from the UI
    expect(container.querySelector('img')).not.toBeInTheDocument();
  });

  it('does not render image section if imageUrl is empty or whitespace', () => {
    const { container } = renderFlashcard({ imageUrl: '   ' });
    expect(container.querySelector('img')).not.toBeInTheDocument();
  });
});

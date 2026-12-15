import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { VoiceRecallWorkspace } from './VoiceRecallWorkspace';
import { DictionaryService } from '../../../services/DictionaryService';
import type { DictionaryItem } from '../hooks/useFlashcardsSession';

jest.mock('../../../services/DictionaryService', () => ({
    DictionaryService: {
        evaluateVoiceSentence: jest.fn(),
    },
}));

class MockMediaRecorder {
    static isTypeSupported = jest.fn(() => true);
    state: 'inactive' | 'recording' = 'inactive';
    mimeType = 'audio/webm';
    ondataavailable: ((e: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;
    onerror: (() => void) | null = null;

    start() {
        this.state = 'recording';
    }

    stop() {
        if (this.state === 'inactive') return;
        this.state = 'inactive';
        this.ondataavailable?.({ data: new Blob(['spoken'], { type: this.mimeType }) });
        this.onstop?.();
    }
}

const sampleCards: DictionaryItem[] = [
    {
        id: 101,
        highlightedText: 'resilient',
        translatedText: 'устойчивый',
        context: 'An idea is like a resilient parasite.',
    } as DictionaryItem,
    {
        id: 102,
        highlightedText: 'deadline',
        translatedText: 'крайний срок',
        context: 'The deadline is tomorrow.',
    } as DictionaryItem,
];

describe('VoiceRecallWorkspace', () => {
    const originalMediaRecorder = (window as unknown as { MediaRecorder?: unknown }).MediaRecorder;
    const originalMediaDevices = navigator.mediaDevices;

    beforeEach(() => {
        jest.clearAllMocks();
        (window as unknown as { MediaRecorder: unknown }).MediaRecorder = MockMediaRecorder;
        Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: {
                getUserMedia: jest.fn().mockResolvedValue({
                    getTracks: () => [{ stop: jest.fn() }],
                }),
            },
        });
    });

    afterEach(() => {
        (window as unknown as { MediaRecorder?: unknown }).MediaRecorder = originalMediaRecorder;
        Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: originalMediaDevices,
        });
    });

    it('records a spoken sentence, displays transcript + word checks, and submits FSRS batch rating', async () => {
        (DictionaryService.evaluateVoiceSentence as jest.Mock).mockResolvedValueOnce({
            transcript: 'Our team stayed resilient before the deadline.',
            is_correct: true,
            status: 'natural',
            feedback: 'Natural usage of both target words.',
            improved_version: 'Our team stayed resilient before the deadline.',
            word_checks: [
                { word: 'resilient', used: true, accurate: true },
                { word: 'deadline', used: true, accurate: true },
            ],
        });

        const onCompletePair = jest.fn();

        render(
            <IntlProvider locale="en" messages={{}}>
                <VoiceRecallWorkspace
                    cards={sampleCards}
                    learningLanguage="en"
                    fluentLanguage="ru"
                    playingItemId={null}
                    onPlayPronunciation={jest.fn()}
                    onWordClick={jest.fn()}
                    onCompletePair={onCompletePair}
                />
            </IntlProvider>
        );

        expect(screen.getByText('resilient')).toBeInTheDocument();
        expect(screen.getByText('deadline')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /Record sentence/i }));

        const stopBtn = await screen.findByRole('button', { name: /Stop & Evaluate/i });
        fireEvent.click(stopBtn);

        await waitFor(() => {
            expect(screen.getByTestId('voice-recall-result')).toBeInTheDocument();
        });

        expect(screen.getByText('Our team stayed resilient before the deadline.')).toBeInTheDocument();
        expect(screen.getByText(/resilient: used/i)).toBeInTheDocument();
        expect(screen.getByText(/deadline: used/i)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /^Good$/i }));
        expect(onCompletePair).toHaveBeenCalledWith([101, 102], 'good', expect.any(Number));
    });
});

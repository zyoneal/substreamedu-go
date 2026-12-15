import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LessonStudioModal } from './LessonStudioModal';
import { LessonService } from '../../../services/LessonService';

jest.mock('../../../services/LessonService', () => ({
  sanitizeLessonTitle: (t: string) => t || 'Video English Lesson',
  sampleSubtitlesForLesson: (subs: any[]) => subs || [],
  LessonService: {
    generateLesson: jest.fn(),
    saveLesson: jest.fn(),
  },
}));

describe('LessonStudioModal P0-05 grounding & partial drafts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('surfaces incomplete sections and suggested action before publishing a partial draft', async () => {
    (LessonService.generateLesson as jest.Mock).mockResolvedValue({
      title: 'Short Clip',
      level: 'B1',
      estimated_time_min: 45,
      summary: 'Partial draft',
      vocabulary: [],
      comprehension_questions: [],
      grammar_focus: [],
      speaking_prompts: ['Discuss the scene.'],
      homework_idea: 'Write a short reflection.',
      draft_status: {
        is_partial: true,
        incomplete_sections: ['vocabulary', 'comprehension_questions', 'grammar_focus'],
        suggested_action: 'No usable subtitles were found in this fragment. Load subtitles before publishing.',
        grounded_quote_count: 0,
        provider_used: 'transcript_fallback',
      },
    });

    render(
      <LessonStudioModal
        isOpen={true}
        onClose={jest.fn()}
        videoTitle="Short Clip"
        subtitles={[]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Generate Lesson/i }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        /Partial draft — incomplete sections before publishing: Vocabulary, Comprehension, Grammar/i,
      );
    });
    expect(screen.getByRole('status')).toHaveTextContent(/Load subtitles before publishing/i);
  });

  it('labels verified transcript quotes separately from synthetic teaching examples', async () => {
    (LessonService.generateLesson as jest.Mock).mockResolvedValue({
      title: 'Grounded Lesson',
      level: 'B2',
      estimated_time_min: 45,
      summary: 'Summary',
      vocabulary: [
        {
          word: 'agreement',
          definition: 'A shared understanding.',
          context: 'You should have respected the agreement.',
          timestamp_sec: 180,
          cefr: 'B1',
          source_type: 'transcript_quote',
          cue_ref: {
            cue_index: 0,
            start_sec: 180,
            end_sec: 185,
            quote: 'You should have respected the agreement.',
          },
        },
      ],
      comprehension_questions: [
        {
          question: 'At 03:00, what should have been respected?',
          type: 'multiple-choice',
          options: ['The agreement', 'Nothing'],
          correct_index: 0,
          explanation: 'Stated at 03:00.',
          source_type: 'transcript_quote',
          cue_ref: {
            cue_index: 0,
            start_sec: 180,
            end_sec: 185,
            quote: 'You should have respected the agreement.',
          },
        },
      ],
      grammar_focus: [
        {
          pattern: 'Modal Perfect',
          rule: 'should have + V3',
          example_from_video: 'You should have respected the agreement.',
          exercise_gap_fill: 'You ___ the agreement.',
          exercise_answer: 'should have respected',
          source_type: 'transcript_quote',
          cue_ref: {
            cue_index: 0,
            start_sec: 180,
            end_sec: 185,
            quote: 'You should have respected the agreement.',
          },
        },
        {
          pattern: 'Synthetic Conditional',
          rule: 'If + past simple',
          example_from_video: 'If she studied harder, she would pass.',
          exercise_gap_fill: 'If she ___ harder, she would pass.',
          exercise_answer: 'studied',
          source_type: 'teaching_example',
        },
      ],
      speaking_prompts: ['Discuss the agreement.'],
      homework_idea: 'Write 4 sentences.',
      draft_status: {
        is_partial: false,
        grounded_quote_count: 3,
        provider_used: 'ai',
      },
    });

    render(
      <LessonStudioModal
        isOpen={true}
        onClose={jest.fn()}
        videoTitle="Grounded Lesson"
        subtitles={[{ start: 180, end: 185, text: 'You should have respected the agreement.' }]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Generate Lesson/i }));

    await waitFor(() => {
      expect(screen.getByText('Vocabulary')).toBeInTheDocument();
    });
    expect(screen.queryByText(/Partial draft/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Vocabulary/i }));
    expect(screen.getByText(/Verified quote \(3:00\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Grammar/i }));
    expect(screen.getByText(/Verified video quote \(3:00\):/i)).toBeInTheDocument();
    expect(screen.getByText(/Teaching example \(not from video\):/i)).toBeInTheDocument();
  });
});

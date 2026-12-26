import { cleanSubtitleText } from './subtitleCleaner';

export interface StitchableSubtitle {
  id?: number;
  name?: string;
  startTimeMs: number;
  endTimeMs: number;
  text: string;
  [key: string]: any;
}

interface TimedWord {
  word: string;
  cueName: string;
  startTimeMs: number;
  endTimeMs: number;
  isDialogueStart: boolean;
}

const COMMON_ABBREVIATIONS = new Set([
  'mr.', 'mrs.', 'ms.', 'dr.', 'prof.', 'sr.', 'jr.', 'vs.', 'etc.',
  'e.g.', 'i.e.', 'u.s.', 'u.k.', 'approx.', 'no.', 'fig.', 'st.',
  'gen.', 'gov.', 'sgt.', 'capt.', 'col.', 'lt.'
]);

/** The longest phrase that is still read at a glance and fits under the video, with its translation, without scrolling. */
const MAX_PHRASE = 170;

const CLAUSE_START = /^(and|but|or|so|because|although|however|while|when|if|which|who|where|then)$/i;
const PART_START = /^(that|to|of|in|on|at|for|from|with|about|into|as|than|like|by|the|a|an|i|you|he|she|it|we|they)$/i;

/** How many words of a too long phrase go into its first part: up to a clause, else up to a smaller part, never a scrap. */
function firstPart(tokens: TimedWord[]): number {
  const cut = (isBreak: (index: number) => boolean) => {
    for (let index = tokens.length - 1; index >= tokens.length * 0.4; index--) if (isBreak(index)) return index;
    return 0;
  };
  return cut(index => /[,;:]$/.test(tokens[index - 1].word) || CLAUSE_START.test(tokens[index].word))
    || cut(index => PART_START.test(tokens[index].word) && !PART_START.test(tokens[index - 1].word))
    || Math.max(1, tokens.length - 1);
}

/**
 * Reassembles raw subtitle cues into complete, grammatically unbroken sentences.
 * Prevents sentences from being chopped in half across arbitrary 2-second subtitle cues.
 * Only a phrase longer than MAX_PHRASE is divided: automatic subtitles have no punctuation and would never end.
 */
export function stitchSubtitleSentences<T extends StitchableSubtitle>(rawCues: T[] | null | undefined): T[] {
  if (!Array.isArray(rawCues) || rawCues.length === 0) {
    return [];
  }

  // 1. Sanitize and extract word tokens with interpolated millisecond timestamps
  const timedWords: TimedWord[] = [];

  for (const cue of rawCues) {
    const rawText = typeof cue.text === 'string' ? cue.text : '';
    const cleaned = cleanSubtitleText(rawText).trim();
    if (!cleaned) continue;

    const cueName = cue.name || 'Subtitles';
    const startMs = typeof cue.startTimeMs === 'number'
      ? cue.startTimeMs
      : typeof (cue as any).start === 'number'
        ? ((cue as any).start > 10000 ? (cue as any).start : (cue as any).start * 1000)
        : 0;

    const endMs = typeof cue.endTimeMs === 'number'
      ? cue.endTimeMs
      : typeof (cue as any).end === 'number'
        ? ((cue as any).end > 10000 ? (cue as any).end : (cue as any).end * 1000)
        : startMs + 2500;

    const duration = Math.max(150, endMs - startMs);

    // Check for dialogue lines within the cue
    const lines = cleaned.split('\n');
    let lineStartRatio = 0;

    for (const line of lines) {
      const trimmedLine = line.trim();
      if (!trimmedLine) continue;

      const isDialogue = /^[-–—]\s+/.test(trimmedLine);
      const textWithoutDash = trimmedLine.replace(/^[-–—]\s+/, '');
      const tokens = textWithoutDash.split(/\s+/).filter(Boolean);
      if (tokens.length === 0) continue;

      const lineRatio = tokens.length / (cleaned.split(/\s+/).filter(Boolean).length || 1);
      const lineDuration = duration * lineRatio;
      const lineStart = startMs + duration * lineStartRatio;
      const tokenDuration = lineDuration / tokens.length;

      for (let i = 0; i < tokens.length; i++) {
        timedWords.push({
          word: tokens[i],
          cueName,
          startTimeMs: Math.round(lineStart + i * tokenDuration),
          endTimeMs: Math.round(lineStart + (i + 1) * tokenDuration),
          isDialogueStart: i === 0 && isDialogue
        });
      }

      lineStartRatio += lineRatio;
    }
  }

  if (timedWords.length === 0) {
    return [];
  }

  // 2. Assemble word tokens into complete sentences
  const result: T[] = [];
  let currentSentenceTokens: TimedWord[] = [];
  let phraseLength = 0;
  const lengthOf = (tokens: TimedWord[]) => tokens.reduce((sum, { word }) => sum + word.length + 1, -1);
  const push = (tokens: TimedWord[]) => {
    const text = tokens.map(({ word }) => word).join(' ').trim();
    if (!text) return;
    result.push({
      id: result.length + 1,
      name: tokens[0].cueName,
      startTimeMs: tokens[0].startTimeMs,
      endTimeMs: tokens[tokens.length - 1].endTimeMs,
      text
    } as T);
  };

  for (let i = 0; i < timedWords.length; i++) {
    const current = timedWords[i];
    currentSentenceTokens.push(current);
    phraseLength += current.word.length + (currentSentenceTokens.length > 1 ? 1 : 0);
    if (phraseLength > MAX_PHRASE && currentSentenceTokens.length > 1) {
      push(currentSentenceTokens.splice(0, firstPart(currentSentenceTokens)));
      phraseLength = lengthOf(currentSentenceTokens);
    }

    const w = current.word;
    const lowerW = w.toLowerCase().replace(/['"”’)]+$/, '');

    // Terminal punctuation check (. ! ?)
    const hasTerminalPunctuation = /[.!?]$/.test(w) || /[.!?]['"”’)\]]+$/.test(w);
    const isAbbreviation = COMMON_ABBREVIATIONS.has(lowerW) || /^\d+\.\d+$/.test(w);

    const next = timedWords[i + 1];
    const isBigGap = next && (next.startTimeMs - current.endTimeMs > 1600);
    const isNextDialogue = next && next.isDialogueStart;
    const isLastToken = !next;

    // Safety guard against runaway run-on sentences without punctuation
    const currentDuration = currentSentenceTokens.length > 0
      ? current.endTimeMs - currentSentenceTokens[0].startTimeMs
      : 0;
    const isRunaway = currentSentenceTokens.length >= 22 || currentDuration > 8000;
    const isClauseBreak = isRunaway && (
      /[,;:]$/.test(w) ||
      (next && /^(and|but|so|because|although|however|while|when|if)$/i.test(next.word)) ||
      (next && /^[A-Z]/.test(next.word))
    );

    const isSentenceEnd = (hasTerminalPunctuation && !isAbbreviation) ||
      isBigGap ||
      isNextDialogue ||
      isLastToken ||
      isClauseBreak;

    if (isSentenceEnd) {
      push(currentSentenceTokens);
      currentSentenceTokens = [];
      phraseLength = 0;
    }
  }

  return result;
}

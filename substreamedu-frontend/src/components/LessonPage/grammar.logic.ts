import type { LessonGrammarPoint } from '../../services/LessonService';

export function usableGrammar(g: LessonGrammarPoint) {
  const line = g.exercise_gap_fill?.trim();
  if (!line || line.split('___').length !== 2 || !g.exercise_answer?.trim()) return false;
  const context = line.replace('___', ' ').match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu) || [];
  return (
    !/[-–—,…]$|\.\.\.$/.test(line) &&
    context.filter((word) => !/^(um+|uh+|erm+|hmm+)$/i.test(word)).length >= 3
  );
}

export function grammarClue(g: LessonGrammarPoint) {
  const answer = g.exercise_answer.trim().toLowerCase();
  if (/^(but|yet|although|even though|however|whereas|nevertheless)$/.test(answer)) return 'contrastClue';
  if (answer === 'and') return 'additionClue';
  if (answer === 'or') return 'alternativeClue';
  if (answer === 'so' && /,\s*___/.test(g.exercise_gap_fill)) return 'resultClue';
  if (/^(because|because of|due to)$/.test(answer)) return 'causeClue';
  if (/^(therefore|as a result|consequently)$/.test(answer)) return 'resultClue';
  if (/^(if|unless|provided that|as long as)$/.test(answer)) return 'conditionClue';
  if (/^(will|'ll|shall|going to|be going to)$/.test(answer)) return 'futureClue';
  if (/^(should|could|would|must|might) have\b/.test(answer)) return 'modalClue';
  if (/\bpreposition/i.test(g.pattern)) return 'prepositionClue';
  if (/\b(past|present|future|tense|verb|conditional|passive|perfect|gerund|infinitive)\b/i.test(g.pattern))
    return 'verbClue';
  return 'phraseClue';
}

export function grammarHint(answer: string) {
  return answer
    .trim()
    .split(/\s+/)
    .map((word) => (word.length === 1 ? '•' : word[0] + word.slice(1).replace(/[\p{L}\p{N}]/gu, '•')))
    .join(' ');
}

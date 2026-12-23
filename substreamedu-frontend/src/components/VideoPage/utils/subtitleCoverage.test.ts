import { analyzeCoverage } from './subtitleCoverage';
import { loadEnglishLexiconFromData, resetEnglishLexiconForTests } from '../../../utils/englishLexicon';

const cue = (text: string, startTimeMs = 0) => ({ text, startTimeMs });
const known = (highlightedText: string) => ({ highlightedText, status: 'review', repetitionLevel: 3 });
beforeAll(() => loadEnglishLexiconFromData({ v: 1, m: { walk: '+s,+ed', dog: '+s' } }));
afterAll(resetEnglishLexiconForTests);

it('counts occurrences independently of unique lemmas, sibling cards and duplicate cues', () => {
    const result = analyzeCoverage([cue('Dogs walked. Dogs walked!'), cue('Dogs walked. Dogs walked!'),
        cue('Dogs walked.', 2500), cue('Sam 12 B2 don’t xyzz')], [
        known('walk'), { highlightedText: 'walked' }, { highlightedText: 'dogs', status: 'new' },
        { ...known('dog'), cardType: 1 }, known('Sam Hill'),
    ]);
    expect(result).toMatchObject({ mastered: 3, learning: 3, other: 3, total: 9, unique: 5 });
});

it('suggests frequent phrases once with the original start and skips mastered phrases', () => {
    const cues = [cue('Give up now. Look back!', 1200), cue('Give up now. Look back!', 4500)];
    const result = analyzeCoverage(cues, [known('look back')]);
    expect(result.phrases).toEqual([{ text: 'give up now', count: 2, start: 1.2 }]);
    expect(result.mastered).toBe(0);
});

it('excludes function words, singletons and fully covered phrases', () => {
    expect(analyzeCoverage([cue('In the. In the. Dogs walk! Dogs walk! New thing.')],
        [known('walk'), known('dog')]).phrases).toHaveLength(0);
    expect(analyzeCoverage([cue('123 …')], []).total).toBe(0);
});

it('caps results at ten and keeps the highest frequency first', () => {
    const lines = 'alpha beta.gamma delta.epsilon zeta.eta theta.iota kappa.lambda mu.nu xi.omicron pi.rho sigma.tau upsilon.phi chi.psi omega.';
    const result = analyzeCoverage([cue(lines + lines + 'psi omega.')], []);
    expect(result.phrases).toHaveLength(10);
    expect(result.phrases[0].text).toBe('psi omega');
});

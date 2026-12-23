import { phraseChoice } from './phraseChoice';

it('preserves the exact surface form and prefers the longest expression', () => {
    expect(phraseChoice('put', 'I put up with it.', ['put up'])).toBe('put up with');
    expect(phraseChoice('puts', 'She puts up with it.')).toBe('puts up with');
    expect(phraseChoice('putting', 'I am putting up with it.', ['put up with'])).toBe('putting up with');
    expect(phraseChoice('up', 'She gave up yesterday.')).toBe('gave up');
    expect(phraseChoice('deal', 'Deal with this now.', ['deal with'])).toBe('Deal with');
    expect(phraseChoice('day', "Let's call it a day.")).toBe('call it a day');
});

it('rejects partial tokens, ambiguous occurrences, unrelated hints and names', () => {
    expect(phraseChoice('put', 'Output up with it.')).toBeNull();
    expect(phraseChoice('put', 'I put it here and put up with it.')).toBeNull();
    expect(phraseChoice('put', 'Just put. Up with it!', ['put up with'])).toBeNull();
    expect(phraseChoice('York', 'New York City', ['New York'])).toBeNull();
    expect(phraseChoice('bank', 'The river bank is dry.', ['bank account', 'river'])).toBeNull();
    expect(phraseChoice('bank', 'We met at the bank.', ['bank'])).toBeNull();
});

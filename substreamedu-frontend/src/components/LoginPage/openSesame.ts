import type { Lines } from '../PhraseStage/stage';

/** The password from “Ali Baba” is known in every language, so the phrase explains itself. */
export const OPEN_SESAME = {
  before: 'Two words and the door is yours: ',
  text: '“Open sesame!”',
  lines: ['OPEN', 'SESAME'] as Lines,
};

interface Meaning { readonly text: string; readonly lines: Lines }

const MEANINGS: Readonly<Record<string, Meaning>> = {
  en: { text: 'let me in', lines: ['LET', 'ME IN'] },
  uk: { text: 'Сезаме, відчинися!', lines: ['СЕЗАМЕ', 'ВІДЧИНИСЯ'] },
  ru: { text: 'Сезам, откройся!', lines: ['СЕЗАМ', 'ОТКРОЙСЯ'] },
  pl: { text: 'Sezamie, otwórz się!', lines: ['SEZAMIE', 'OTWÓRZ SIĘ'] },
  es: { text: '¡Ábrete, sésamo!', lines: ['ÁBRETE', 'SÉSAMO'] },
  de: { text: 'Sesam, öffne dich!', lines: ['SESAM', 'ÖFFNE DICH'] },
  pt: { text: 'Abre-te, sésamo!', lines: ['ABRE-TE', 'SÉSAMO'] },
  tr: { text: 'Açıl susam açıl!', lines: ['AÇIL', 'SUSAM AÇIL'] },
};

export const sesameFor = (locale: string): Meaning => MEANINGS[locale.toLowerCase().split(/[-_]/)[0]] || MEANINGS.en;

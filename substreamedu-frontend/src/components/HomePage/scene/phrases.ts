/** One demo phrase: the subtitle it is spoken in and the English side of the sculpture. */
export interface ScenePhrase {
  readonly id: 'film' | 'video' | 'book' | 'song';
  readonly before: string;
  readonly text: string;
  /** Both sides of the sculpture always have exactly two lines. */
  readonly lines: readonly [string, string];
}

export interface PhraseMeaning {
  readonly text: string;
  readonly lines: readonly [string, string];
}

export const PHRASES: readonly ScenePhrase[] = [
  { id: 'film', before: 'We’ve been rehearsing for four hours — ', text: 'let’s call it a day.', lines: ['LET’S CALL', 'IT A DAY'] },
  { id: 'video', before: 'Big night tonight. ', text: 'Break a leg!', lines: ['BREAK', 'A LEG'] },
  { id: 'book', before: '“Don’t worry,” she said. “It’s a ', text: 'piece of cake.”', lines: ['PIECE', 'OF CAKE'] },
  { id: 'song', before: 'Go on, tell me everything. ', text: 'I’m all ears.', lines: ['I’M ALL', 'EARS'] },
];

const meaning = (text: string, first: string, second: string): PhraseMeaning => ({ text, lines: [first, second] });

/** What a native speaker would say, in the order of PHRASES. English readers get a plain paraphrase. */
export const MEANINGS: Readonly<Record<string, readonly PhraseMeaning[]>> = {
  en: [
    meaning('that’s enough for today', 'ENOUGH', 'FOR TODAY'), meaning('good luck!', 'GOOD', 'LUCK'),
    meaning('very easy', 'VERY', 'EASY'), meaning('I’m listening', 'I’M', 'LISTENING'),
  ],
  uk: [
    meaning('на сьогодні досить', 'НА СЬОГОДНІ', 'ДОСИТЬ'), meaning('ні пуху ні пера!', 'НІ ПУХУ', 'НІ ПЕРА'),
    meaning('раз плюнути', 'РАЗ', 'ПЛЮНУТИ'), meaning('уважно слухаю', 'УВАЖНО', 'СЛУХАЮ'),
  ],
  ru: [
    meaning('на сегодня хватит', 'НА СЕГОДНЯ', 'ХВАТИТ'), meaning('ни пуха ни пера!', 'НИ ПУХА', 'НИ ПЕРА'),
    meaning('проще простого', 'ПРОЩЕ', 'ПРОСТОГО'), meaning('внимательно слушаю', 'ВНИМАТЕЛЬНО', 'СЛУШАЮ'),
  ],
  pl: [
    meaning('na dziś wystarczy', 'NA DZIŚ', 'WYSTARCZY'), meaning('połamania nóg!', 'POŁAMANIA', 'NÓG'),
    meaning('bułka z masłem', 'BUŁKA', 'Z MASŁEM'), meaning('zamieniam się w słuch', 'ZAMIENIAM', 'SIĘ W SŁUCH'),
  ],
  es: [
    meaning('dejémoslo por hoy', 'DEJÉMOSLO', 'POR HOY'), meaning('¡mucha suerte!', 'MUCHA', 'SUERTE'),
    meaning('pan comido', 'PAN', 'COMIDO'), meaning('soy todo oídos', 'SOY TODO', 'OÍDOS'),
  ],
  de: [
    meaning('Schluss für heute', 'SCHLUSS', 'FÜR HEUTE'), meaning('Hals- und Beinbruch!', 'HALS- UND', 'BEINBRUCH'),
    meaning('ein Kinderspiel', 'EIN', 'KINDERSPIEL'), meaning('ich bin ganz Ohr', 'ICH BIN', 'GANZ OHR'),
  ],
  pt: [
    meaning('por hoje é só', 'POR HOJE', 'É SÓ'), meaning('boa sorte!', 'BOA', 'SORTE'),
    meaning('mamão com açúcar', 'MAMÃO', 'COM AÇÚCAR'), meaning('sou todo ouvidos', 'SOU TODO', 'OUVIDOS'),
  ],
  tr: [
    meaning('bugünlük bu kadar', 'BUGÜNLÜK', 'BU KADAR'), meaning('bol şans!', 'BOL', 'ŞANS'),
    meaning('çocuk oyuncağı', 'ÇOCUK', 'OYUNCAĞI'), meaning('kulağım sende', 'KULAĞIM', 'SENDE'),
  ],
};

export function meaningsFor(locale: string): readonly PhraseMeaning[] {
  return MEANINGS[locale.toLowerCase().split(/[-_]/)[0]] || MEANINGS.en;
}

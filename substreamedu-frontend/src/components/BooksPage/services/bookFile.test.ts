import { TextDecoder as NodeTextDecoder } from 'util';
import { readText, UNKNOWN_ENCODING } from './bookFile';

/** Node 20 reads Windows-1252 as Latin-1 and loses its quotes and dashes; browsers follow the standard, and so does this one. */
const HIGH = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
class Decoder extends NodeTextDecoder {
  constructor(private readonly label = 'utf-8', options?: { fatal?: boolean }) { super(label === 'windows-1252' ? 'latin1' : label, options); }

  decode(bytes?: Uint8Array) {
    if (this.label !== 'windows-1252') return super.decode(bytes);
    return Array.from(bytes ?? [], byte => (byte >= 0x80 && byte <= 0x9f ? HIGH[byte - 0x80] : String.fromCharCode(byte))).join('');
  }
}

beforeAll(() => { global.TextDecoder = Decoder as unknown as typeof TextDecoder; });

/** Writes a text in a one-byte encoding. */
const write = (text: string, encoding: string) => {
  const table = new Map(Array.from({ length: 256 }, (_, byte) => [new Decoder(encoding).decode(Uint8Array.of(byte)), byte]));
  return Uint8Array.from(Array.from(text), letter => {
    const byte = table.get(letter);
    if (byte === undefined) throw new Error(`${letter} is not in ${encoding}`);
    return byte;
  });
};
const utf8 = (text: string) => Uint8Array.from(Buffer.from(text, 'utf8'));

const ENGLISH = '“Don’t go to the café,” she said — it’s naïve… £5 for a crème brûlée, à la carte.';

it.each([
  ['UTF-8', utf8(`${ENGLISH} Привіт, світе!`), `${ENGLISH} Привіт, світе!`],
  ['UTF-8 with a mark', utf8(`\ufeff${ENGLISH}`), ENGLISH],
  ['UTF-16', Uint8Array.from([0xff, 0xfe, ...Array.from(Buffer.from(ENGLISH, 'utf16le'))]), ENGLISH],
  ['Windows-1252', write(ENGLISH, 'windows-1252'), ENGLISH],
  ['Windows-1252, only punctuation', write('“Don’t” — he said.', 'windows-1252'), '“Don’t” — he said.'],
  ['Windows-1252, Spanish', write('¿Qué pasó? El niño comió piña en Ávila. ¡Sí!', 'windows-1252'), '¿Qué pasó? El niño comió piña en Ávila. ¡Sí!'],
  ['Windows-1251, Ukrainian', write('Привіт! Їжак і ґава — друзі, з’їли п’ять яблук. The End', 'windows-1251'), 'Привіт! Їжак і ґава — друзі, з’їли п’ять яблук. The End'],
  ['Windows-1251, Russian', write('ГЛАВА ПЕРВАЯ. «Ёлка» стояла в углу, и все молчали.', 'windows-1251'), 'ГЛАВА ПЕРВАЯ. «Ёлка» стояла в углу, и все молчали.'],
])('reads %s', (_name, bytes, text) => {
  expect(readText(bytes)).toBe(text);
});

it('keeps UTF-8 when one letter of it is cut', () => {
  expect(readText(utf8('Привіт, світе! Це довга розповідь').slice(0, -1))).toContain('Привіт, світе!');
});

it.each([
  ['KOI8-R', write('Привет, это длинный рассказ о зиме.', 'koi8-r')],
  ['DOS', write('Привет, это длинный рассказ о зиме.', 'ibm866')],
  ['Windows-1250', write('Łódź była piękna, a chłopak szedł długo.', 'windows-1250')],
  ['Windows-1254', write('Kırmızı ışık altında yağmur yağıyordu, çocuk koştu.', 'windows-1254')],
  ['Greek', write('Καλημέρα, αυτή είναι μια μεγάλη ιστορία.', 'windows-1253')],
  ['a picture', Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d)],
])('does not take %s for another encoding', (_name, bytes) => {
  expect(() => readText(bytes)).toThrow(UNKNOWN_ENCODING);
});

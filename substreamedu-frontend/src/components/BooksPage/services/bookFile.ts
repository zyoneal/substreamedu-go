/** Why a file is not taken: these words are shown to the visitor (see KNOWN_MESSAGES), errors of libraries never are. */
export class BookFileError extends Error {}

export const DAMAGED_EPUB = 'This EPUB file is damaged or is not a book. Try downloading it again.';
export const EMPTY_TEXT = 'There is no text in this file.';
export const UNKNOWN_ENCODING = 'We could not read the letters in this file. Save it in UTF-8 and upload it again.';

const decode = (bytes: Uint8Array, encoding: string, fatal = false) => new TextDecoder(encoding, { fatal }).decode(bytes);
const count = (text: string, what: RegExp) => (text.match(what) ?? []).length;

const CYRILLIC_WORD = /^(?:[А-ЯЁІЇЄҐЎ]?[а-яёіїєґў'’]+|[А-ЯЁІЇЄҐЎ'’]+)$/;
const LATIN = 'A-Za-zÀ-ÖØ-öø-ÿŒœŠšŽžŸ';
const LATIN_WORD = /^(?:[A-ZÀ-ÖØ-ÞŒŠŽŸ]?[a-zß-öø-ÿœšž]+|[A-ZÀ-ÖØ-ÞŒŠŽŸ]+)$/;
/** Signs that never stand inside a word: there was a letter of another encoding. */
const SIGN_IN_WORD = new RegExp(`[${LATIN}][‚ƒ„ˆ‰¡-¦¨¯±-³µ¹¼-¿][${LATIN}]`);

/** Nearly every word that is longer than a letter looks like a word. */
const looksRight = (words: string[], word: RegExp) => words.filter(one => word.test(one)).length >= words.length * 0.9;

function isCyrillic(text: string) {
  const words = (text.match(/[A-Za-zА-яЁёІіЇїЄєҐґЎў]{2,}/g) ?? []).filter(word => /[^A-Za-z]/.test(word));
  const letters = words.join('');
  // Text in KOI8-R read this way has its capital and small letters swapped.
  return words.length > 0 && looksRight(words, CYRILLIC_WORD) && count(letters, /[а-яёіїєґў]/g) >= count(letters, /[А-ЯЁІЇЄҐЎ]/g);
}

function isWestern(text: string) {
  if (/[\u0080-\u009f]/.test(text) || SIGN_IN_WORD.test(text)) return false;
  const words = (text.match(new RegExp(`[${LATIN}]{2,}`, 'g')) ?? []).filter(word => /[^A-Za-z]/.test(word));
  // Turkish letters of Windows-1254 turn into these ones.
  const turkish = words.filter(word => /[ÐÝÞðýþ]/.test(word)).length;
  return looksRight(words, LATIN_WORD) && words.filter(word => /[A-Za-z]/.test(word)).length >= words.length * 0.9
    && (turkish < 3 || turkish <= words.length * 0.2);
}

/** Reads a text file in UTF-8, UTF-16, Windows-1251 or Windows-1252 and refuses it when the encoding is not clear. */
export function readText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return decode(bytes, 'utf-16le');
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return decode(bytes, 'utf-16be');
  if (bytes.includes(0)) throw new BookFileError(UNKNOWN_ENCODING);
  try {
    return decode(bytes, 'utf-8', true);
  } catch { /* Not UTF-8, or a few bytes of it are broken. */ }
  const text = decode(bytes, 'utf-8');
  if (count(text, /[^\u0000-\u007f\ufffd]/g) > count(text, /\ufffd/g) * 10) return text; // eslint-disable-line no-control-regex
  const cyrillic = decode(bytes, 'windows-1251');
  if (isCyrillic(cyrillic)) return cyrillic;
  const western = decode(bytes, 'windows-1252');
  if (isWestern(western)) return western;
  throw new BookFileError(UNKNOWN_ENCODING);
}

import { readFileSync } from 'fs';
import { join } from 'path';
import postcss from 'postcss';

const COMPONENTS = join(__dirname, '..');
const strength = (selector: string) => (selector.match(/\.[\w-]+|\[[^\]]+\]/g) ?? []).length;
const colorsOf = (file: string) => {
  const found: string[] = [];
  postcss.parse(readFileSync(join(COMPONENTS, file), 'utf8')).walkDecls('--room', ({ parent }) => {
    if (parent?.type === 'rule') found.push(...(parent as postcss.Rule).selectors);
  });
  return found;
};

/** The order of CSS files in a built page is not known: of two equally strong rules any can win. */
it.each(['BooksPage/css/BookReader.module.css'])('a page changes the color of its room for sure: %s', file => {
  const shared = Math.max(...colorsOf('shared/RoomPage.module.css').map(strength));
  const own = colorsOf(file);
  expect(own.length).toBeGreaterThan(0);
  own.forEach(selector => expect(strength(selector)).toBeGreaterThan(shared));
});

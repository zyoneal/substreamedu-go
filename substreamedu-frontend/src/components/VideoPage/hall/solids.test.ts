import { readFileSync } from 'fs';
import { join } from 'path';
import postcss, { AtRule, Rule } from 'postcss';

/** Any of these makes `preserve-3d` flat, a running animation or transition of them too: the sides vanish and then snap back. */
const FLATTENS = /^(opacity|filter|backdrop-filter|overflow|clip-path|mask|mix-blend-mode|contain)$/;
const COMPONENTS = join(__dirname, '../..');

/** The classes of the element that a selector styles, or none when it styles a pseudo-element. */
const styled = (selector: string) => {
  const last = selector.replace(/\[[^\]]*\]/g, '').split(/[\s>+~]+/).pop() ?? '';
  return last.includes('::') ? [] : last.match(/\.[\w-]+/g) ?? [];
};

function flatSolids(css: string): string[] {
  const root = postcss.parse(css);
  const solids = new Set<string>();
  root.walkDecls('transform-style', decl => {
    if (decl.value === 'preserve-3d') (decl.parent as Rule).selectors.flatMap(styled).forEach(name => solids.add(name));
  });
  const flattening = new Set<string>();
  root.walkAtRules('keyframes', (frames: AtRule) => {
    frames.walkDecls(FLATTENS, () => { flattening.add(frames.params); });
  });
  const found: string[] = [];
  root.walkRules(rule => {
    if (!rule.selectors.some(selector => styled(selector).some(name => solids.has(name)))) return;
    rule.each(node => {
      if (node.type !== 'decl') return;
      const words = node.value.split(/[\s,]+/);
      if (FLATTENS.test(node.prop)
        || (/^transition(-property)?$/.test(node.prop) && words.some(word => word === 'all' || FLATTENS.test(word)))
        || (/^animation(-name)?$/.test(node.prop) && words.some(word => flattening.has(word)))) found.push(`${rule.selector} { ${node.prop} }`);
    });
  });
  return found;
}

describe('CSS solids', () => {
  it.each([
    'VideoPage/hall/VideoHall.module.css',
    'VideoPage/room/PlayerRoom.module.css',
    'shared/TurningSolid.module.css',
    'ui/modal.module.css',
    'SongsPage/Songs.module.css',
    'GroupsPage/GroupsPage.module.css',
    'GroupsPage/classroom/Classroom.module.css',
    'LessonPage/room/Book.module.css',
    'DictionaryItemsPage/DictionaryItemsPage.module.css',
    'TextPasteHighlighter/TextPaste.module.css',
    'ProfilePage/ProfilePage.module.css',
    'LoadingPage/LoadingPage.module.css',
    'TiktokPage/css/TiktokPage.module.css',
    'BooksPage/shelf/BookShelf.module.css',
    'SubtitlesPage/reel/SubtitleReel.module.css',
    'Subscribe/pile/Pile.module.css',
  ])('stay solid while they move: %s', file => {
    const css = readFileSync(join(COMPONENTS, file), 'utf8');
    expect(css).toContain('preserve-3d');
    expect(flatSolids(css)).toEqual([]);
  });

  it('notices what makes a solid flat', () => {
    expect(flatSolids(`
      .box { transform-style: preserve-3d; animation: enter 1s; transition: transform 1s, opacity 1s; }
      .row .box[data-off='true'] { opacity: 0; }
      .box > .side, .box::before { opacity: 0; }
      @keyframes enter { from { opacity: 0; } }
    `)).toEqual(['.box { animation }', '.box { transition }', ".row .box[data-off='true'] { opacity }"]);
  });
});

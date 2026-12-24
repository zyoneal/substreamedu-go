import fs from 'fs';
import path from 'path';

const cssFiles = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return cssFiles(full);
    return entry.name.endsWith('.css') ? [full] : [];
});

const value = (body: string, property: string) =>
    body.match(new RegExp(`(?:^|;|\\s)${property}:\\s*([^;]+)`))?.[1].trim();

it('never paints text in the color of its own background', () => {
    const src = path.join(__dirname, '..');
    const invisible = cssFiles(src).flatMap(file => {
        const css = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
        return Array.from(css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
            .filter(([, , body]) => {
                const color = value(body, 'color');
                return color && color === (value(body, 'background') || value(body, 'background-color'));
            })
            .map(([, selector]) => `${path.relative(src, file)} ${selector.trim()}`);
    });
    expect(invisible).toEqual([]);
});

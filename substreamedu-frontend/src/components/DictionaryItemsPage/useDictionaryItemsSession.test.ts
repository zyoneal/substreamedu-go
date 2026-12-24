import { highlightContext } from './useDictionaryItemsSession';

describe('highlightContext (LLM05 XSS protection)', () => {
    it('highlights matched word inside plain context', () => {
        const html = highlightContext('We need to run a test.', 'run', 'hl');
        expect(html).toBe('We need to <strong class="hl">run</strong> a test.');
    });

    it('escapes raw and entity-encoded HTML/XSS payloads in context', () => {
        const rawXss = 'Watch <img src=x onerror=alert(1)> and run fast';
        const htmlRaw = highlightContext(rawXss, 'run', 'hl');
        expect(htmlRaw).not.toContain('<img');
        expect(htmlRaw).toContain('&lt;img src=x onerror=alert(1)&gt;');
        expect(htmlRaw).toContain('<strong class="hl">run</strong>');

        const encodedXss = 'Watch &lt;script&gt;alert(1)&lt;/script&gt; and run fast';
        const htmlEncoded = highlightContext(encodedXss, 'run', 'hl');
        expect(htmlEncoded).not.toContain('<script>');
        expect(htmlEncoded).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
        expect(htmlEncoded).toContain('<strong class="hl">run</strong>');
    });
});

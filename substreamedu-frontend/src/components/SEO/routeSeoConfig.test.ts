import {
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  resolveRouteSeo,
} from './routeSeoConfig';

describe('routeSeoConfig', () => {
  it('delegates homepage "/" to HomePage SEO component', () => {
    expect(resolveRouteSeo('/')).toBeNull();
  });

  it('returns indexable self-referencing canonical metadata for public pages including /books', () => {
    const books = resolveRouteSeo('/books');
    expect(books).not.toBeNull();
    expect(books?.robots).toBe('index, follow');
    expect(buildCanonicalUrl(books?.canonicalPath)).toBe('https://substreamedu.com/books');

    const breadcrumb = buildBreadcrumbJsonLd(books!);
    expect(breadcrumb).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
    });
  });

  it('marks private and dynamic workspace routes as noindex, nofollow without canonical', () => {
    for (const path of ['/dashboard', '/login', '/admin', '/profile', '/groups/abc', '/lesson/token123', '/ui-kit']) {
      const meta = resolveRouteSeo(path);
      expect(meta?.robots).toBe('noindex, nofollow');
      expect(meta?.canonicalPath).toBeUndefined();
    }
  });

  it('normalizes trailing slashes on public routes', () => {
    const videos = resolveRouteSeo('/videos/');
    expect(videos?.canonicalPath).toBe('/videos');
    expect(videos?.robots).toBe('index, follow');
  });
});

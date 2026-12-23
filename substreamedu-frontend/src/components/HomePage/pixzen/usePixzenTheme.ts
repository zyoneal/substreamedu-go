import { useLayoutEffect } from 'react';

const PIXZEN_CLASS = 'pixzen';
const LIGHT_THEME_COLOR = '#FFFFFF';

/**
 * Scopes the Pixzen light editorial theme to the routes that mount it.
 * Tokens are defined on `body.pixzen` (see src/styles/pixzen.css), so the global
 * Header, portals and modals inherit them without touching other routes.
 */
export function usePixzenTheme(): void {
  useLayoutEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const previousThemeColor = themeMeta?.content ?? null;
    const previousHtmlBackground = html.style.backgroundColor;
    const previousBackground = body.style.backgroundColor;

    body.classList.add(PIXZEN_CLASS);
    html.style.backgroundColor = LIGHT_THEME_COLOR;
    body.style.backgroundColor = LIGHT_THEME_COLOR;
    if (themeMeta) themeMeta.content = LIGHT_THEME_COLOR;

    return () => {
      body.classList.remove(PIXZEN_CLASS);
      html.style.backgroundColor = previousHtmlBackground;
      body.style.backgroundColor = previousBackground;
      if (themeMeta && previousThemeColor !== null) themeMeta.content = previousThemeColor;
    };
  }, []);
}

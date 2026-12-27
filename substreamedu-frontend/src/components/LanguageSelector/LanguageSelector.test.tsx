import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import LanguageSelector from './LanguageSelector';

describe('LanguageSelector (Spring Dropdown)', () => {
  it('opens listbox on click, selects a language, and closes', () => {
    const onLanguageSelect = jest.fn();
    render(
      <IntlProvider locale="en" messages={{}}>
        <LanguageSelector
          currentLanguage="uk"
          onLanguageSelect={onLanguageSelect}
          detectedRegion="UA"
        />
      </IntlProvider>
    );

    const trigger = screen.getByRole('button', { name: /select language/i });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    const options = screen.getAllByRole('option');
    expect(options.length).toBeGreaterThan(0);

    fireEvent.click(options[0]);
    expect(onLanguageSelect).toHaveBeenCalledTimes(1);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('answers to the keys of a list and returns the focus to its button', () => {
    const onLanguageSelect = jest.fn();
    render(
      <IntlProvider locale="en" messages={{}}>
        <LanguageSelector currentLanguage="uk" onLanguageSelect={onLanguageSelect} detectedRegion="UA" />
      </IntlProvider>
    );
    const trigger = screen.getByRole('button', { name: /select language/i });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    const options = screen.getAllByRole('option');
    expect(document.activeElement).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    expect(options[options.length - 1]).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'Home' });
    expect(options[0]).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 't' });
    expect(document.activeElement!.textContent).toMatch(/^T/);

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();
    expect(onLanguageSelect).not.toHaveBeenCalled();
  });

  it.each([
    ['off the left edge', -41, '53px'],
    ['off the right edge', 321, '-153px'],
    ['inside the screen', 100, '0px'],
  ])('keeps the list on a narrow screen: %s', (_name, left, moved) => {
    const layout = [
      jest.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(400),
      jest.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(220),
      jest.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockReturnValue(left),
    ];
    render(
      <IntlProvider locale="en" messages={{}}>
        <LanguageSelector currentLanguage="uk" onLanguageSelect={jest.fn()} />
      </IntlProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /select language/i }));
    expect((screen.getByRole('listbox').style as CSSStyleDeclaration & { translate: string }).translate).toBe(moved);
    layout.forEach(spy => spy.mockRestore());
  });
});

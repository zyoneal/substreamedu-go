import React from 'react';
import { screen, fireEvent, within } from '@testing-library/react';
import { render } from '../../testUtils/intl';
import DesignSystemPage from './DesignSystemPage';

describe('DesignSystemPage (/ui-kit)', () => {
  it('renders both Pixzen Light and Cinematic Espresso surfaces in split mode by default', () => {
    render(<DesignSystemPage />);

    expect(
      screen.getByRole('heading', { name: 'UI kit' })
    ).toBeInTheDocument();
    expect(screen.getByTestId('surface-panel-pixzen')).toBeInTheDocument();
    expect(screen.getByTestId('surface-panel-espresso')).toBeInTheDocument();
  });

  it('switches to single surface preview when selecting Pixzen Light or Cinematic Espresso', () => {
    render(<DesignSystemPage />);

    fireEvent.click(screen.getByRole('tab', { name: 'Pixzen Light' }));
    expect(screen.getByTestId('surface-panel-pixzen')).toBeInTheDocument();
    expect(screen.queryByTestId('surface-panel-espresso')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Cinematic Espresso' }));
    expect(screen.getByTestId('surface-panel-espresso')).toBeInTheDocument();
    expect(screen.queryByTestId('surface-panel-pixzen')).not.toBeInTheDocument();
  });

  it('moves into the chosen room together with the header', () => {
    render(<DesignSystemPage />);
    const page = screen.getByRole('main').firstElementChild as HTMLElement;
    expect(page).toHaveAttribute('data-tone', 'light');

    fireEvent.click(within(screen.getByRole('group', { name: 'Rooms' })).getByRole('button', { name: 'video' }));
    expect(page).toHaveAttribute('data-tone', 'dark');
    expect(page.style.getPropertyValue('--room')).toBe('var(--scene-video-room)');
    expect(document.documentElement.style.getPropertyValue('--practice-room')).toBe('var(--scene-video-room)');
  });

  it('opens a window and asks before deleting', () => {
    render(<DesignSystemPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Open a window' }));
    expect(screen.getByRole('dialog', { name: 'A window' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ask before deleting' }));
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });
});

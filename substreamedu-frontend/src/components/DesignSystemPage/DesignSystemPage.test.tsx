import React from 'react';
import { screen, fireEvent } from '@testing-library/react';
import { render } from '../../testUtils/intl';
import DesignSystemPage from './DesignSystemPage';

describe('DesignSystemPage (/ui-kit)', () => {
  it('renders both Pixzen Light and Cinematic Espresso surfaces in split mode by default', () => {
    render(<DesignSystemPage />);

    expect(
      screen.getByRole('heading', { name: /Design System & Dual-Surface Primitives/i })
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
});

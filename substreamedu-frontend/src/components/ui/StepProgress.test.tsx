import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  StepProgress,
  STEP_LINE_SPRING,
  STEP_FILL_SPRING,
  STEP_CHECK_SPRING,
  STEP_POP_SPRING,
  STEP_ACTIVE_SPRING,
  CHECK_DRAW_DELAY_SEC,
} from './StepProgress';

const SAMPLE_STEPS = [
  { id: 'email', label: 'Email' },
  { id: 'verify', label: 'Verify' },
  { id: 'ready', label: 'Ready' },
] as const;

describe('StepProgress', () => {
  it('uses the exact DesignBookmark spring parameters', () => {
    expect(STEP_LINE_SPRING).toEqual({ k: 160, c: 22 });
    expect(STEP_FILL_SPRING).toEqual({ k: 260, c: 24 });
    expect(STEP_CHECK_SPRING).toEqual({ k: 140, c: 20 });
    expect(STEP_POP_SPRING).toEqual({ k: 500, c: 14 });
    expect(STEP_ACTIVE_SPRING).toEqual({ k: 300, c: 26 });
    expect(CHECK_DRAW_DELAY_SEC).toBe(0.12);
  });

  it('renders step labels and tracks current, done, and upcoming states', () => {
    const { rerender } = render(
      <StepProgress steps={SAMPLE_STEPS} currentStep={0} ariaLabel="Sign-in progress" />
    );

    const group = screen.getByRole('group', { name: /sign-in progress/i });
    expect(group).toBeInTheDocument();

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveAttribute('aria-current', 'step');
    expect(items[0]).toHaveAttribute('data-step-state', 'current');
    expect(items[1]).toHaveAttribute('data-step-state', 'upcoming');
    expect(items[2]).toHaveAttribute('data-step-state', 'upcoming');

    rerender(<StepProgress steps={SAMPLE_STEPS} currentStep={1} ariaLabel="Sign-in progress" />);
    expect(items[0]).toHaveAttribute('data-step-state', 'done');
    expect(items[1]).toHaveAttribute('aria-current', 'step');
    expect(items[1]).toHaveAttribute('data-step-state', 'current');
    expect(items[2]).toHaveAttribute('data-step-state', 'upcoming');

    rerender(<StepProgress steps={SAMPLE_STEPS} currentStep={2} ariaLabel="Sign-in progress" />);
    expect(items[0]).toHaveAttribute('data-step-state', 'done');
    expect(items[1]).toHaveAttribute('data-step-state', 'done');
    expect(items[2]).toHaveAttribute('aria-current', 'step');
    expect(items[2]).toHaveAttribute('data-step-state', 'done');
  });

  it('allows clicking a completed step when onStepClick is provided', () => {
    const onStepClick = jest.fn();
    render(
      <StepProgress
        steps={SAMPLE_STEPS}
        currentStep={1}
        onStepClick={onStepClick}
        ariaLabel="Sign-in progress"
      />
    );

    const emailBtn = screen.getByRole('button', { name: 'Email' });
    fireEvent.click(emailBtn);
    expect(onStepClick).toHaveBeenCalledWith(0);
    expect(screen.queryByRole('button', { name: 'Verify' })).not.toBeInTheDocument();
  });
});

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { Button, buttonVariants } from './button';
import { Card, cardVariants, CardHeader, CardTitle, CardDescription, CardContent } from './card';
import { Input, Textarea } from './input';
import { Badge, badgeVariants } from './Badge';
import { PageHeader } from './PageHeader';
import { EmptyState } from './EmptyState';
import { Skeleton } from './Skeleton';
import { Row, RowList } from './Row';
import {
  spring,
  springFlick,
  fadeTransition,
  overlayTransition,
  exitTransition,
} from '../../lib/motion';

const RAW_HEX_PATTERN = /#[0-9a-fA-F]{3,8}/;

describe('Dual-Surface UI Kit Primitives (Phase 3A — DESIGN.md)', () => {
  it('renders Button variants with semantic tokens, crisp 8px radius, zero hover lifts, and zero raw hex', () => {
    const onClick = jest.fn();
    render(
      <Button variant="primary" size="lg" onClick={onClick}>
        Start review
      </Button>
    );

    const btn = screen.getByRole('button', { name: 'Start review' });
    expect(btn).toBeInTheDocument();
    expect(btn.className).not.toMatch(RAW_HEX_PATTERN);
    expect(btn.className).not.toMatch(/rounded-full/);
    expect(btn.className).not.toMatch(/translate-y/);

    for (const variant of ['primary', 'accent', 'secondary', 'outline', 'ghost', 'destructive', 'link'] as const) {
      const cls = buttonVariants({ variant });
      expect(cls).not.toMatch(RAW_HEX_PATTERN);
      expect(cls).not.toMatch(/rounded-full/);
      expect(cls).not.toMatch(/translate-y/);
    }

    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders Card variants flat with zero hover lifts, zero decorative shadows, and zero raw hex', () => {
    const { container } = render(
      <Card variant="plain">
        <CardHeader>
          <CardTitle>Vocabulary deck</CardTitle>
          <CardDescription>42 cards due today</CardDescription>
        </CardHeader>
        <CardContent>Ready for review</CardContent>
      </Card>
    );

    expect(screen.getByText('Vocabulary deck')).toBeInTheDocument();
    expect(screen.getByText('42 cards due today')).toBeInTheDocument();
    expect(container.firstElementChild?.className).not.toMatch(RAW_HEX_PATTERN);

    for (const variant of ['default', 'plain', 'muted', 'interactive', 'bento', 'elevated', 'dashed'] as const) {
      const cls = cardVariants({ variant });
      expect(cls).not.toMatch(RAW_HEX_PATTERN);
      expect(cls).not.toMatch(/translate-y/);
      expect(cls).not.toMatch(/shadow-/);
    }
  });

  it('renders Input and Textarea cleanly with refs, 8px radius, and invalid state', () => {
    const inputRef = React.createRef<HTMLInputElement>();
    const textareaRef = React.createRef<HTMLTextAreaElement>();

    render(
      <>
        <Input ref={inputRef} placeholder="Search vocabulary" invalid />
        <Textarea ref={textareaRef} placeholder="Add mnemonic note" />
      </>
    );

    const input = screen.getByPlaceholderText('Search vocabulary');
    const textarea = screen.getByPlaceholderText('Add mnemonic note');
    expect(inputRef.current).toBe(input);
    expect(textareaRef.current).toBe(textarea);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input.className).toMatch(/border-danger/);
    expect(input.className).toMatch(/rounded-md/);
    expect(input.className).not.toMatch(RAW_HEX_PATTERN);
    expect(textarea.className).not.toMatch(RAW_HEX_PATTERN);
  });

  it('renders compact 6px sentence-case Badges with quiet 6px status dots and zero pills/uppercase', () => {
    const { container } = render(
      <>
        <Badge variant="cefr">B2</Badge>
        <Badge variant="srs-mastered">Mastered</Badge>
        <Badge variant="srs-learning">Learning</Badge>
      </>
    );

    expect(screen.getByText('B2')).toBeInTheDocument();
    expect(screen.getByText('Mastered')).toBeInTheDocument();

    const dots = container.querySelectorAll('[aria-hidden="true"]');
    expect(dots.length).toBe(2);

    for (const variant of ['default', 'cefr', 'srs-new', 'srs-learning', 'srs-mastered', 'success', 'danger', 'warning'] as const) {
      const cls = badgeVariants({ variant });
      expect(cls).not.toMatch(RAW_HEX_PATTERN);
      expect(cls).not.toMatch(/rounded-full/);
      expect(cls).not.toMatch(/\buppercase\b/);
      expect(cls).toMatch(/rounded-sm/);
    }
  });

  it('renders open-canvas RowList and Row with keyboard/click handling and meta slot', () => {
    const onSelect = jest.fn();
    render(
      <RowList>
        <Row
          title="get the hang of"
          subtitle="You will get the hang of it."
          meta="18.4d · 94.2%"
          onClick={onSelect}
        />
        <Row title="Static entry" meta="A1" />
      </RowList>
    );

    expect(screen.getByRole('list')).toBeInTheDocument();
    const interactiveRow = screen.getByRole('button', { name: /get the hang of/i });
    expect(screen.getByText('18.4d · 94.2%')).toBeInTheDocument();

    expect(interactiveRow.tagName).toBe('BUTTON');
    expect(interactiveRow).toHaveAttribute('type', 'button');
    fireEvent.click(interactiveRow);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('listitem')).toHaveTextContent('Static entry');
  });

  it('renders PageHeader with eyebrow, title, subtitle, and actions', () => {
    render(
      <PageHeader
        eyebrow="Design system"
        title="SubStreamEdu UI Kit"
        subtitle="Dual-surface tokenized primitives"
        actions={<Button size="sm">Inspect</Button>}
      />
    );

    expect(screen.getByText('Design system')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'SubStreamEdu UI Kit' })).toBeInTheDocument();
    expect(screen.getByText('Dual-surface tokenized primitives')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Inspect' })).toBeInTheDocument();
  });

  it('renders EmptyState with status role and action slots', () => {
    render(
      <EmptyState
        eyebrow="Empty deck"
        title="No saved phrases yet"
        description="Highlight any word in a video or book to add it here."
        action={<Button>Open video</Button>}
      />
    );

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByText('No saved phrases yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open video' })).toBeInTheDocument();
  });

  it('renders Skeleton with aria-hidden', () => {
    const { container } = render(<Skeleton variant="bento" />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('exposes bounded critically-damped motion presets', () => {
    expect(spring.bounce).toBe(0);
    expect(spring.duration).toBeLessThanOrEqual(0.25);
    expect(springFlick.bounce).toBeLessThanOrEqual(0.2);
    expect(fadeTransition.duration).toBeLessThanOrEqual(0.2);
    expect(overlayTransition.duration).toBeLessThanOrEqual(0.25);
    expect(exitTransition.duration).toBeLessThanOrEqual(0.2);
  });
});

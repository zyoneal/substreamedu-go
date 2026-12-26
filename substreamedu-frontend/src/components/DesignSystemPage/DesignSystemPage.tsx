import React, { useState } from 'react';
import { BookOpen, Lightbulb, Layers } from 'lucide-react';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CopyButton,
  EmptyState,
  FocusModeToggle,
  Input,
  ConfirmModal,
  Modal,
  PageHeader,
  Row,
  RowList,
  SegmentedControl,
  Skeleton,
  StorageMeter,
  Textarea,
} from '../ui';
import styles from './DesignSystemPage.module.css';

type SurfaceViewMode = 'pixzen' | 'espresso' | 'split';

const VIEW_OPTIONS = [
  { value: 'pixzen' as const, label: 'Pixzen Light' },
  { value: 'espresso' as const, label: 'Cinematic Espresso' },
  { value: 'split' as const, label: 'Split Compare' },
];

const COLOR_SWATCHES = [
  { name: 'Canvas', cssVar: '--color-canvas', className: styles.swatchCanvas },
  { name: 'Surface Elevated', cssVar: '--color-surface-elevated', className: styles.swatchSurface },
  { name: 'Surface Hover', cssVar: '--color-surface-hover', className: styles.swatchHover },
  { name: 'Primary', cssVar: '--color-primary', className: styles.swatchPrimary },
  { name: 'Cognitive Accent', cssVar: '--color-accent', className: styles.swatchAccent },
  { name: 'Success', cssVar: '--color-success', className: styles.swatchSuccess },
  { name: 'Danger', cssVar: '--color-danger', className: styles.swatchDanger },
  { name: 'Hairline Strong', cssVar: '--color-hairline-strong', className: styles.swatchHairline },
] as const;

const FSRS_SAMPLE_SEGMENTS = [
  { id: 'mastered', label: 'Mastered', value: 148, tone: 'mastered' as const },
  { id: 'learning', label: 'Learning', value: 64, tone: 'learning' as const },
  { id: 'new', label: 'New', value: 28, tone: 'new' as const },
];

interface SurfaceShowcaseProps {
  surface: 'pixzen' | 'espresso';
}

const SurfaceShowcase: React.FC<SurfaceShowcaseProps> = ({ surface }) => {
  const [sampleTab, setSampleTab] = useState<'vocab' | 'grammar' | 'fsrs'>('vocab');
  const [focusActive, setFocusActive] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const isLight = surface === 'pixzen';

  return (
    <section
      data-surface={surface}
      data-testid={`surface-panel-${surface}`}
      className={styles.surfaceCanvas}
      aria-label={isLight ? 'Light Default surface' : 'Dark Cinema surface'}
    >
      <div className={styles.surfaceBanner}>
        <h2 className={styles.surfaceTitle}>
          {isLight ? 'Surface 01 · Light Default' : 'Surface 02 · Dark Cinema'}
        </h2>
        <Badge variant="outline">{isLight ? 'body.pixzen' : ':root / media'}</Badge>
      </div>

      {/* Tokens */}
      <div className={styles.section}>
        <h3 className={styles.sectionLabel}>Semantic Color Tokens</h3>
        <div className={styles.swatchGrid}>
          {COLOR_SWATCHES.map((swatch) => (
            <div key={swatch.cssVar} className={styles.swatchCard}>
              <div className={`${styles.swatchPreview} ${swatch.className}`} />
              <div className={styles.swatchMeta}>
                <span className={styles.swatchName}>{swatch.name}</span>
                <span className={styles.swatchVar}>{swatch.cssVar}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Typography */}
      <div className={styles.section}>
        <h3 className={styles.sectionLabel}>Typography · Geist & Geist Mono</h3>
        <div className={styles.typeSpecimen}>
          <p className={styles.typeDisplay}>Acquire vocabulary directly from cinema.</p>
          <p className={styles.typeBody}>
            Highlight any idiom in synchronized subtitles or graded readers to capture context,
            native audio, and bidirectional FSRS flashcards.
          </p>
          <p className={styles.typeMono}>00:14:28.420 · FSRS-v4 · STABILITY 18.4d · RETENTION 94.2%</p>
        </div>
      </div>

      {/* Buttons */}
      <div className={styles.section}>
        <h3 className={styles.sectionLabel}>Buttons</h3>
        <div className={styles.row}>
          <Button variant="primary">Primary CTA</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="accent">Accent</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Destructive</Button>
          <Button variant="primary" size="sm">Small</Button>
        </div>
      </div>

      {/* Badges */}
      <div className={styles.section}>
        <h3 className={styles.sectionLabel}>Badges & FSRS tiers</h3>
        <div className={styles.row}>
          <Badge variant="cefr">B2</Badge>
          <Badge variant="srs-mastered">Mastered</Badge>
          <Badge variant="srs-learning">Learning</Badge>
          <Badge variant="srs-new">New</Badge>
          <Badge variant="accent">AI context</Badge>
          <Badge variant="danger">Leech</Badge>
          <Badge variant="outline">45 min</Badge>
        </div>
      </div>

      {/* Rows */}
      <div className={styles.section}>
        <h3 className={styles.sectionLabel}>Open-canvas rows</h3>
        <RowList>
          <Row
            title="The Little Prince — Chapter 1"
            subtitle="Antoine de Saint-Exupéry"
            meta="A1 · 8 min · 1,450 words"
            trailing={<Badge variant="srs-mastered">Mastered</Badge>}
            interactive
          />
          <Row
            title="get the hang of"
            subtitle="You'll get the hang of it after a few scenes."
            meta="18.4d · 94.2%"
            trailing={<Badge variant="srs-learning">Learning</Badge>}
            interactive
          />
        </RowList>
      </div>

      {/* Cards & Inputs */}
      <div className={styles.section}>
        <h3 className={styles.sectionLabel}>Cards & inputs</h3>
        <div className={styles.cardGrid}>
          <Card variant="plain">
            <CardHeader>
              <CardTitle>Plain container</CardTitle>
              <CardDescription>Flat neutral surface with a 1px hairline border</CardDescription>
            </CardHeader>
            <CardContent>
              <StorageMeter segments={FSRS_SAMPLE_SEGMENTS} compact />
            </CardContent>
          </Card>

          <Card variant="interactive">
            <CardHeader>
              <CardTitle>Interactive card</CardTitle>
              <CardDescription>Hairline and surface shift on hover without lift</CardDescription>
            </CardHeader>
            <CardContent className={styles.skeletonStack}>
              <Skeleton variant="line" />
              <Skeleton variant="line" className={styles.skeletonShort} />
            </CardContent>
          </Card>
        </div>

        <div className={styles.formGrid}>
          <Input placeholder="Filter dictionary or paste YouTube URL..." aria-label="Sample input" />
          <Textarea placeholder="Add personal mnemonic or dialogue note..." aria-label="Sample textarea" />
        </div>
      </div>

      {/* Motion Primitives */}
      <div className={styles.section}>
        <h3 className={styles.sectionLabel}>Physics Motion Primitives</h3>
        <div className={styles.row}>
          <SegmentedControl
            ariaLabel={`Sample segmented tabs on ${surface}`}
            variant={isLight ? 'light' : 'dark'}
            value={sampleTab}
            onChange={setSampleTab}
            options={[
              { value: 'vocab', label: 'Vocabulary' },
              { value: 'grammar', label: 'Grammar' },
              { value: 'fsrs', label: 'FSRS Queue' },
            ]}
          />
          <CopyButton
            text="SubStreamEdu UI Kit"
            label="Copy token"
            variant={isLight ? 'light' : 'dark'}
            size="sm"
          />
          <FocusModeToggle
            active={focusActive}
            onToggle={() => setFocusActive((prev) => !prev)}
          />
        </div>
      </div>

      {/* Hints and windows (Spec 205) */}
      <div className={styles.section}>
        <h3 className={styles.sectionLabel}>Hint, window and transcription</h3>
        <div className={styles.row}>
          <Button variant="secondary" data-tip="Shown after half a second, or at once with Tab">Point at me</Button>
          <Button variant="secondary" onClick={() => setModalOpen(true)}>Open a window</Button>
          <Button variant="secondary" onClick={() => setConfirmOpen(true)}>Ask before deleting</Button>
          <span className={styles.transcription}>[ˌpɹɒnənsɪˈeɪʃən] [ˈθɔːtfəl] [ˈmɛʒə]</span>
        </div>
        <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} size="sm">
          <Modal.Header title="A window" onClose={() => setModalOpen(false)} />
          <Modal.Body>
            <Input aria-label="Any text" placeholder="Tab stays inside, Escape returns to the button" />
          </Modal.Body>
        </Modal>
        <ConfirmModal isOpen={confirmOpen} onClose={() => setConfirmOpen(false)} onConfirm={() => setConfirmOpen(false)} variant="danger"
          title="Delete the lesson?" message="Students will lose access to it. Saved words will remain." confirmText="Delete" />
      </div>

      {/* Empty State */}
      <div className={styles.section}>
        <h3 className={styles.sectionLabel}>Empty State</h3>
        <EmptyState
          compact
          icon={<BookOpen size={20} />}
          eyebrow="READY TO LEARN"
          title="No cards due right now"
          description="Highlight phrases while watching a film or reading a graded book to queue your next FSRS review."
          action={<Button size="sm">Open Video Studio</Button>}
          secondaryAction={<Button variant="secondary" size="sm">Browse Books</Button>}
        />
      </div>
    </section>
  );
};

const DesignSystemPage: React.FC = () => {
  usePixzenTheme();
  const [viewMode, setViewMode] = useState<SurfaceViewMode>('split');

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <PageHeader
          eyebrow={
            <>
              <Layers size={13} aria-hidden="true" />
              <span>SubStreamEdu · UI Kit</span>
            </>
          }
          title="Design System & Dual-Surface Primitives"
          subtitle="Live canonical source of truth for DESIGN.md true-neutral Light Default and Dark Cinema tokens, Geist typography, and foundation primitives."
          actions={
            <div className={styles.controlsRow}>
              <SegmentedControl
                ariaLabel="Surface preview mode"
                variant="light"
                size="sm"
                value={viewMode}
                onChange={setViewMode}
                options={VIEW_OPTIONS}
              />
              <Badge variant="accent">
                <Lightbulb size={11} aria-hidden="true" />
                <span>Spec 98</span>
              </Badge>
            </div>
          }
        />

        <div
          className={`${styles.splitGrid} ${viewMode === 'split' ? styles.splitGridDual : ''}`}
        >
          {(viewMode === 'pixzen' || viewMode === 'split') && (
            <SurfaceShowcase surface="pixzen" />
          )}
          {(viewMode === 'espresso' || viewMode === 'split') && (
            <SurfaceShowcase surface="espresso" />
          )}
        </div>
      </div>
    </main>
  );
};

export default DesignSystemPage;

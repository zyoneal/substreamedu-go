import React, { CSSProperties, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { RoomColor, toneOf } from '../LearningPage/room/room.logic';
import { useRoomHeader } from '../LearningPage/room/useRoomHeader';
import { ClassBench } from '../GroupsPage/ClassBench';
import { crowdOf } from '../GroupsPage/classes.logic';
import base from '../GroupsPage/GroupsPage.module.css';
import { TurningSolid } from '../shared/TurningSolid';
import { ConfirmModal, Modal, SegmentedControl } from '../ui';
import type { ModalTone } from '../ui/modal';
import { SurfaceShowcase, SurfaceViewMode, VIEW_OPTIONS } from './SurfaceShowcase';
import styles from './DesignSystemPage.module.css';

interface Room {
  readonly id: RoomColor;
  /** The pages that stand in it. */
  readonly pages: string;
  /** The colour of a solid in it and of the letters on the solid. */
  readonly front: string;
  readonly letters: string;
}

const DARK = '--home-ink-inverse';
const ROOMS: readonly Room[] = [
  { id: 'open', pages: '/, /dashboard', front: '--scene-open-front', letters: '--scene-open-top' },
  { id: 'video', pages: '/videos', front: '--scene-video-front', letters: DARK },
  { id: 'film', pages: '/videos with a file', front: '--scene-film-front', letters: DARK },
  { id: 'book', pages: 'books and texts', front: '--scene-book-front', letters: DARK },
  { id: 'song', pages: '/songs, /tt', front: '--scene-song-front', letters: '--scene-song-top' },
  { id: 'memory', pages: '/learning, /admin', front: '--scene-memory-front', letters: '--scene-memory-top' },
  { id: 'city', pages: '/dictionary', front: '--scene-city-front', letters: DARK },
  { id: 'class', pages: '/groups', front: '--scene-class-front', letters: '--scene-class-side' },
  { id: 'me', pages: '/profile', front: '--scene-me-words', letters: '--home-ink' },
  { id: 'bot', pages: '/telegramBot', front: '--scene-bot-topic', letters: '--scene-bot-side' },
];
const TONES: readonly ModalTone[] = ['word', 'film', 'video', 'book', 'song', 'memory', 'city', 'open', 'class'];
const BENCH = { id: 'kit', name: 'English B2', level: 'B2', role: 'teacher' as const, members: 9 };

/** Everything the pages are built of, live (Spec 213). For developers, so only in English. */
const DesignSystemPage: React.FC = () => {
  usePixzenTheme();
  const [room, setRoom] = useState<Room>(ROOMS[0]);
  useRoomHeader(room.id);
  const [tab, setTab] = useState('First');
  const [tone, setTone] = useState<ModalTone>('word');
  const [isWindowOpen, setWindowOpen] = useState(false);
  const [isConfirmOpen, setConfirmOpen] = useState(false);
  const [viewMode, setViewMode] = useState<SurfaceViewMode>('split');

  return (
    <main>
      <div className={`${base.page} ${styles.page}`} data-tone={toneOf(room.id)}
      style={{ '--room': `var(--scene-${room.id}-room)`, '--front': `var(${room.front})`, '--on-front': `var(${room.letters})` } as CSSProperties}>
      <div className={styles.first}>
        <div className={base.panel}>
          <h1>UI kit</h1>
          <p className={base.legend}>Every page is a room with its own color. Choose one, and this page moves into it.</p>
          <div className={base.tabs} role="group" aria-label="Rooms">
            {ROOMS.map(item => (
              <button key={item.id} type="button" aria-pressed={item === room} onClick={() => setRoom(item)}>{item.id}</button>
            ))}
          </div>
        </div>
        <div className={styles.scene}>
          <TurningSolid className={styles.solid} face={{ key: room.id, tone: 'word', content: room.id }} />
          <TurningSolid className={styles.small} face={{ key: room.id, tone: 'translation', content: `--scene-${room.id}-room · ${room.pages}` }} />
        </div>
      </div>

      <section className={styles.part} aria-labelledby="kit-controls">
        <div>
          <h2 id="kit-controls">Controls</h2>
          <p>Square and in the ink of the room. One black button on a screen, everything else is underlined.</p>
        </div>
        <div className={styles.things}>
          <div className={`${base.actions} ${styles.controls}`}>
            <button type="button" className={base.boxButton}>Main action</button>
            <button type="button" className={base.textButton}>Another action</button>
            <button type="button" className={base.boxButton} disabled>Not now</button>
          </div>
          <div className={base.tabs} role="group" aria-label="Sample tabs">
            {['First', 'Second', 'Third'].map(name => <button key={name} type="button" aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>)}
          </div>
          <form className={styles.narrow} onSubmit={event => event.preventDefault()}>
            <div className={base.field}>
              <input aria-label="Sample field" placeholder="A field with its button" />
              <button type="submit" className={base.submit} aria-label="Go"><ArrowRight size={26} aria-hidden="true" /></button>
            </div>
            <p className={base.alert}>An error says what to do next.</p>
          </form>
          <div className={`${base.actions} ${styles.controls}`}>
            <button type="button" className={base.textButton} data-tip="Shown after half a second, or at once with Tab">Point at me</button>
            <span className={styles.transcription}>[ˌpɹɒnənsɪˈeɪʃən] [ˈθɔːtfəl] [ˈmɛʒə]</span>
          </div>
        </div>
      </section>

      <section className={styles.part} aria-labelledby="kit-solids">
        <div>
          <h2 id="kit-solids">Solids</h2>
          <p>Solid from the first frame: they move, but never fade, blur or clip.</p>
        </div>
        <ul className={`${base.view} ${styles.bench}`} style={{ '--n': 2, '--notes': 0, '--columns': 7 } as CSSProperties}>
          <li><ul className={base.benches}><ClassBench bench={BENCH} crowd={crowdOf(BENCH.members, BENCH.role, 1)} index={0} facts={['ClassBench', 'B2']} /></ul></li>
        </ul>
      </section>

      <section className={styles.part} aria-labelledby="kit-windows">
        <div>
          <h2 id="kit-windows">Windows</h2>
          <p>A bar that opens into a sheet. Red is only for what cannot be undone.</p>
        </div>
        <div className={styles.things}>
          <div className={base.tabs} role="group" aria-label="Colors of a window">
            {TONES.map(name => <button key={name} type="button" aria-pressed={tone === name} onClick={() => setTone(name)}>{name}</button>)}
          </div>
          <div className={`${base.actions} ${styles.controls}`}>
            <button type="button" className={base.boxButton} onClick={() => setWindowOpen(true)}>Open a window</button>
            <button type="button" className={base.textButton} onClick={() => setConfirmOpen(true)}>Ask before deleting</button>
          </div>
        </div>
        <Modal isOpen={isWindowOpen} onClose={() => setWindowOpen(false)} size="sm" tone={tone}>
          <Modal.Header title="A window" onClose={() => setWindowOpen(false)} />
          <Modal.Body><p>Tab stays inside, Escape returns to the button.</p></Modal.Body>
        </Modal>
        <ConfirmModal isOpen={isConfirmOpen} onClose={() => setConfirmOpen(false)} onConfirm={() => setConfirmOpen(false)} variant="danger"
          title="Delete the lesson?" message="Students will lose access to it. Saved words will remain." confirmText="Delete" />
      </section>

      </div>

      {/* Outside the room: its ink and type would get into these components. */}
      <section className={styles.quiet} aria-labelledby="kit-surfaces">
        <h2 id="kit-surfaces">Quiet parts</h2>
        <p>Components of <code>src/components/ui</code> on the light and the dark surface: for the player, the reader and long lists.</p>
        <div className={styles.view}>
          <SegmentedControl ariaLabel="Surface preview mode" variant="light" size="sm" value={viewMode} onChange={setViewMode} options={VIEW_OPTIONS} />
        </div>
        <div className={`${styles.splitGrid} ${viewMode === 'split' ? styles.splitGridDual : ''}`}>
          {viewMode !== 'espresso' && <SurfaceShowcase surface="pixzen" />}
          {viewMode !== 'pixzen' && <SurfaceShowcase surface="espresso" />}
        </div>
      </section>
    </main>
  );
};

export default DesignSystemPage;

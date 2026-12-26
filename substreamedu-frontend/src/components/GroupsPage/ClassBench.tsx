import React, { CSSProperties, MouseEvent, ReactNode } from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { Bench, Crowd, nameSize, Person } from './classes.logic';
import styles from './GroupsPage.module.css';

interface Props {
  bench: Bench;
  crowd: Crowd;
  index: number;
  lessons?: number;
  description?: string;
  /** What is written under the name instead of the level, the role and the numbers of a class. */
  facts?: readonly string[];
  /** Pressed: its people jump while the other benches go away. */
  chosen?: boolean;
  /** Without an address the bench is only a picture of the class that is being made. */
  to?: string;
  onOpen?: (event: MouseEvent) => void;
  /** Stands under the bench. */
  children?: ReactNode;
}

interface FigureProps {
  person: Person;
  /** Counted from the first one: they stand up one after another. */
  place: number;
  asleep?: boolean;
  chosen?: boolean;
  children?: ReactNode;
}

export const Figure = ({ person: { row, column, who, tall }, place, asleep, chosen, children }: FigureProps) => (
  <span className={styles.place} data-who={who} data-asleep={asleep} data-chosen={chosen} aria-hidden={children ? undefined : true}
    style={{ '--row': row, '--column': column, '--tall': tall.toFixed(2), '--i': place } as CSSProperties}>
    <span className={styles.person} aria-hidden="true"><span className={styles.head} /></span>
    {children}
  </span>
);

/** A class as a solid bench: its name is on the front and its members stand on it (Spec 206). */
export function ClassBench({ bench, crowd, index, lessons, description, facts: own, chosen, to, onOpen, children }: Props) {
  const intl = useIntl();
  const { lines, size } = nameSize(bench.name);
  const facts = own ?? [
    bench.level,
    bench.role && (bench.role === 'teacher'
      ? intl.formatMessage({ id: 'groups.roleTeacher', defaultMessage: 'Teacher' })
      : intl.formatMessage({ id: 'groups.roleStudent', defaultMessage: 'Student' })),
    to && intl.formatMessage({ id: 'groups.members', defaultMessage: '{count, plural, one {# member} other {# members}}' }, { count: bench.members }),
    lessons !== undefined && intl.formatMessage({ id: 'groups.assignmentCount', defaultMessage: '{count, plural, one {# assignment} other {# assignments}}' }, { count: lessons }),
  ].filter(Boolean);

  const solid = <>
    <span className={styles.shadow} />
    <span className={styles.end} />
    <span className={styles.seat} />
    <span className={styles.front}>
      <span className={styles.name} data-lines={lines} style={{ '--size': size.toFixed(4) } as CSSProperties}>{bench.name}</span>
      <span className={styles.facts}>{facts.join(' · ')}</span>
    </span>
    {crowd.people.map((person, place) => <Figure key={place} person={person} place={place} />)}
    {crowd.more > 0 && <span className={styles.more} aria-hidden="true">+{crowd.more}</span>}
  </>;

  return (
    <li className={styles.row} data-chosen={chosen} data-empty={crowd.people.length === 0 || undefined} style={{ '--b': index } as CSSProperties}>
      <div className={styles.space}>
        {to
          ? <Link to={to} className={styles.bench} onClick={onOpen}>{solid}</Link>
          : <div className={styles.bench}>{solid}</div>}
      </div>
      {description && <p className={styles.description}>{description}</p>}
      {children}
    </li>
  );
}

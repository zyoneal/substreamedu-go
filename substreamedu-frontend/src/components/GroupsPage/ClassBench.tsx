import React, { CSSProperties, MouseEvent } from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { Bench, Crowd, nameSize } from './classes.logic';
import styles from './GroupsPage.module.css';

interface Props {
  bench: Bench;
  crowd: Crowd;
  index: number;
  lessons?: number;
  description?: string;
  /** Pressed: its people jump while the other benches go away. */
  chosen?: boolean;
  /** Without an address the bench is only a picture of the class that is being made. */
  to?: string;
  onOpen?: (event: MouseEvent) => void;
}

/** A class as a solid bench: its name is on the front and its members stand on it (Spec 206). */
export function ClassBench({ bench, crowd, index, lessons, description, chosen, to, onOpen }: Props) {
  const intl = useIntl();
  const { lines, size } = nameSize(bench.name);
  const facts = [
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
    {crowd.people.map(({ row, column, who, tall }, place) => (
      <span key={place} className={styles.place} data-who={who} aria-hidden="true"
        style={{ '--row': row, '--column': column, '--tall': tall.toFixed(2), '--i': place } as CSSProperties}>
        <span className={styles.person}><span className={styles.head} /></span>
      </span>
    ))}
    {crowd.more > 0 && <span className={styles.more} aria-hidden="true">+{crowd.more}</span>}
  </>;

  return (
    <li className={styles.row} data-chosen={chosen} style={{ '--b': index } as CSSProperties}>
      <div className={styles.space}>
        {to
          ? <Link to={to} className={styles.bench} onClick={onOpen}>{solid}</Link>
          : <div className={styles.bench}>{solid}</div>}
      </div>
      {description && <p className={styles.description}>{description}</p>}
    </li>
  );
}

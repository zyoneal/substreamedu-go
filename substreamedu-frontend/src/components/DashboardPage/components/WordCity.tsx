import React, { useMemo } from 'react';
import { BlockKind, buildCity } from '../city.logic';
import styles from '../css/DashboardPage.module.css';

const X = 20; // Half of a plot on the screen.
const Y = 11;
const FLOOR = 15;
const SIZE = 0.7; // Share of the plot under the building; the rest is the street.

/** A drawing of the real dictionary; the numbers next to it say the same in text. */
export function WordCity({ words }: { words: Readonly<Record<BlockKind, number>> }) {
  const { mastered, learning, new: fresh } = words;
  const city = useMemo(() => {
    const { blocks } = buildCity({ mastered, learning, new: fresh });
    const shapes = blocks.map(({ column, row, kind, floors }) => {
      const x = (column - row) * X;
      const y = (column + row) * Y;
      const w = X * SIZE;
      const h = Y * SIZE;
      const top = y - floors * FLOOR;
      return {
        key: `${column} ${row}`, kind, order: column + row, x, y, top,
        roof: `M${x} ${top - h}L${x + w} ${top}L${x} ${top + h}L${x - w} ${top}Z`,
        left: `M${x - w} ${top}L${x} ${top + h}V${y + h}L${x - w} ${y}Z`,
        right: `M${x + w} ${top}L${x} ${top + h}V${y + h}L${x + w} ${y}Z`,
      };
    });
    const edge = (pick: (shape: typeof shapes[number]) => number, side: (...values: number[]) => number) => side(...shapes.map(pick));
    const left = edge(s => s.x, Math.min) - X;
    const top = edge(s => s.top, Math.min) - Y;
    const box = [left, top, edge(s => s.x, Math.max) + X - left, edge(s => s.y, Math.max) + Y - top];
    return { shapes, box, first: edge(s => s.order, Math.min) };
  }, [mastered, learning, fresh]);

  return (
    <svg className={styles.city} viewBox={city.box.join(' ')} aria-hidden="true">
      {city.shapes.map(shape => (
        <g key={shape.key} data-kind={shape.kind} style={{ animationDelay: `${(shape.order - city.first) * 30}ms` }}>
          <path d={shape.left} /><path d={shape.right} /><path d={shape.roof} />
        </g>
      ))}
    </svg>
  );
}

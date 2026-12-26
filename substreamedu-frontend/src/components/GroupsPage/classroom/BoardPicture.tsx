import React from 'react';
import { picture } from './boardPicture.logic';

/** What is drawn on the whiteboard, in small: without loading the editor itself. */
export function BoardPicture({ elements, className }: { elements: readonly Record<string, unknown>[]; className?: string }) {
  const { box, shapes } = picture(elements);
  if (!shapes.length) return null;
  return (
    <svg className={className} viewBox={box.join(' ')} preserveAspectRatio="xMinYMin meet" aria-hidden="true">
      {shapes.map(({ id, type, x, y, width, height, turn, stroke, fill, line, lines, size, step, path }) => {
        const paint = { stroke, fill, strokeWidth: line, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
        return (
          <g key={id} transform={turn ? `rotate(${turn} ${x + width / 2} ${y + height / 2})` : undefined}>
            {type === 'text' ? <text x={x} y={y} fill={stroke} fontSize={size}>
              {lines.map((text, index) => <tspan key={index} x={x} y={y + step * index + size}>{text}</tspan>)}
            </text>
              : type === 'ellipse' ? <ellipse cx={x + width / 2} cy={y + height / 2} rx={width / 2} ry={height / 2} {...paint} />
                : type === 'rectangle' ? <rect x={x} y={y} width={width} height={height} rx={Math.min(width, height) * 0.08} {...paint} />
                  : <path d={path} {...paint} />}
          </g>
        );
      })}
    </svg>
  );
}

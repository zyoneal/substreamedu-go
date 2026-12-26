import React from 'react';

/** What is drawn on a cover, in a field of 66 by 100. The colors are those of the book. */
const ART: Readonly<Record<string, React.ReactNode>> = {
  'curated-the-little-prince': <>
    <circle cx="46" cy="98" r="33" fill="var(--b)" /><circle cx="33" cy="90" r="5" fill="var(--c)" /><circle cx="54" cy="84" r="8" fill="var(--c)" />
    <path d="M41 67V56h5v11z" fill="currentColor" /><circle cx="43.500" cy="53" r="3" fill="var(--c)" /><path d="M46 57l9-2-9 5z" fill="var(--c)" />
    <circle cx="12" cy="56" r="1.6" fill="currentColor" /><circle cx="22" cy="68" r="1" fill="currentColor" /><circle cx="60" cy="52" r="1.2" fill="currentColor" />
  </>,
  'curated-aesops-fables': <>
    <path d="M10 86a21 21 0 0 1 42 0z" fill="var(--b)" /><path d="M20 86a11 14 0 0 1 22 0z" fill="var(--c)" />
    <path d="M50 76h11v8H50zM14 86h8v7h-8zM40 86h8v7h-8z" fill="currentColor" /><circle cx="58" cy="79" r="1.1" fill="var(--a)" />
  </>,
  'curated-alices-adventures': <>
    <ellipse cx="33" cy="76" rx="29" ry="18" fill="var(--b)" /><ellipse cx="34" cy="77" rx="22" ry="13" fill="currentColor" /><ellipse cx="35" cy="78.500" rx="15" ry="8.500" fill="var(--c)" /><ellipse cx="36" cy="80" rx="8" ry="4.500" fill="currentColor" />
    <path d="M29 66V50h3v14zM35 66V50h3v14z" fill="var(--c)" />
  </>,
  'curated-tom-sawyer': <>
    {[2, 15, 28, 41, 54].map((x, index) => <path key={x} d={`M${x} 100V62l5-6 5 6v38z`} fill={index < 3 ? 'var(--c)' : 'var(--b)'} />)}
    <path d="M0 72h66v4H0zM0 88h66v4H0z" fill="currentColor" /><path d="M38 52h16v7H38zM44 40h4v12h-4z" fill="var(--b)" />
  </>,
  'curated-sherlock-holmes': <>
    <path d="M42 82l6-6 16 18-7 6z" fill="var(--b)" /><circle cx="30" cy="66" r="21" fill="var(--b)" /><circle cx="30" cy="66" r="15" fill="var(--c)" /><path d="M20 66q10-10 20 0-10 10-20 0z" fill="var(--a)" /><circle cx="30" cy="66" r="4" fill="var(--c)" />
  </>,
  'curated-time-machine': <>
    <circle cx="33" cy="74" r="24" fill="var(--b)" /><circle cx="33" cy="74" r="17" fill="var(--c)" /><path d="M31.500 60h3v14h-3zM33 72.500l11 6-1.500 2.700-11-6z" fill="currentColor" />
    {[0, 45, 90, 135, 180, 225, 270, 315].map(turn => <path key={turn} d="M31.500 46h3v7h-3z" fill="currentColor" transform={`rotate(${turn} 33 74)`} />)}
  </>,
  'curated-great-gatsby': <>
    <path d="M33 66L0 42v14zM33 66L0 78v14zM33 66l33-24v14zM33 66l33 12v14zM33 66l-9 34h18z" fill="var(--b)" /><circle cx="33" cy="66" r="11" fill="var(--c)" /><circle cx="33" cy="66" r="6" fill="currentColor" />
  </>,
  'curated-dorian-gray': <>
    <path d="M12 50h42v46H12z" fill="var(--b)" /><path d="M17 55h32v36H17z" fill="var(--c)" /><path d="M33 60a10 11 0 0 0 0 22v9H20q0-9 13-9z" fill="var(--a)" /><path d="M33 60a10 11 0 0 1 0 22v9h13q0-9-13-9z" fill="currentColor" />
  </>,
  'curated-dracula': <>
    <path d="M0 58q33 22 66 0v42H0z" fill="var(--b)" /><path d="M20 67l5 21 6-19zM46 67l-5 21-6-19z" fill="var(--c)" /><circle cx="25" cy="94" r="2" fill="var(--a)" />
  </>,
  'curated-frankenstein': <path d="M40 42L14 76h15l-7 24 32-36H37l13-22z" fill="var(--c)" />,
};

export function BookArt({ id }: { id: string }) {
  const seed = Array.from(id).reduce((sum, letter) => (sum * 33 + (letter.codePointAt(0) ?? 0)) % 99991, 5);
  return (
    <svg viewBox="0 0 66 100" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      {ART[id] ?? [0, 1, 2, 3, 4].map(index => (
        <path key={index} d={`M0 ${96 - index * 9}h${22 + ((seed >> (index * 2)) % 5) * 11}v-6H0z`} fill={index % 2 ? 'var(--c)' : 'var(--b)'} />
      ))}
    </svg>
  );
}

import type { CSSProperties } from 'react';

// Fixed positions and negative delays avoid a burst of flakes on navigation.
// The stylesheet hides and pauses these ornaments outside the festive theme.
const flakes = [
  [5, 32, 4, 21, -9], [17, 71, 6, 24, -16], [29, 21, 3, 18, -11],
  [40, 61, 5, 27, -22], [53, 4, 4, 22, -13], [63, 46, 6, 25, -7],
  [74, 15, 4, 19, -4], [86, 84, 5, 25, -18], [94, 39, 3, 20, -12],
  [12, 93, 3, 22, -20], [67, 81, 3, 23, -17], [96, 66, 4, 26, -23],
];

export default function WinterSnow({ placement }: { placement: 'hero' | 'menu' }) {
  return (
    <div className={`econ-winter-snow econ-winter-snow-${placement}`} aria-hidden="true">
      {flakes.map(([left, top, size, duration, delay], index) => (
        <span
          key={left}
          style={{
            '--flake-x': `${left}%`, '--flake-y': `${top}%`, '--flake-size': `${size}px`,
            '--flake-duration': `${duration}s`, '--flake-delay': `${delay}s`,
          } as CSSProperties}
          className={index % 4 === 1 ? 'econ-winter-flake crystal' : 'econ-winter-flake'}
        >{index % 4 === 1 ? '❄' : ''}</span>
      ))}
    </div>
  );
}

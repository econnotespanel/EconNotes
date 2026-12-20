import type { CSSProperties } from 'react';

// Stable seed/positions, no JS animation loop and no layout work during falling snow.
const flakes = [
  [5, 32, 4, 21, -9], [17, 71, 6, 24, -16], [29, 21, 3, 18, -11],
  [40, 61, 5, 27, -22], [53, 4, 4, 22, -13], [63, 46, 6, 25, -7],
  [74, 15, 4, 19, -4], [86, 84, 5, 25, -18], [94, 39, 3, 20, -12],
  [12, 93, 3, 22, -20], [67, 81, 3, 23, -17], [96, 66, 4, 26, -23],
  [2, 10, 4, 24, -15], [98, 18, 5, 30, -14], [8, 53, 6, 26, -5],
  [92, 56, 5, 23, -14], [11, 17, 5, 22, -17], [89, 32, 6, 26, -6],
  [22, 8, 3, 25, -8], [38, 42, 4, 21, -15], [56, 91, 6, 30, -23],
  [76, 65, 4, 24, -20], [4, 85, 4, 29, -8], [97, 78, 4, 25, -19],
];
type Placement = 'world' | 'hero' | 'menu' | 'feature';

export default function WinterSnow({ placement }: { placement: Placement }) {
  const count = placement === 'world' ? 24 : 12;
  return (
    <div className={`econ-winter-snow econ-winter-snow-${placement}`} aria-hidden="true">
      {flakes.slice(0,count).map(([left, top, size, duration, delay], index) => (
        <span
          key={left}
          style={{
            '--flake-x': `${left}%`, '--flake-y': `${top}%`, '--flake-size': `${size}px`,
            '--flake-duration': `${duration}s`, '--flake-delay': `${delay}s`,
          } as CSSProperties}
          className={index % 3 === 1 ? 'econ-winter-flake crystal' : 'econ-winter-flake'}
        >{index % 3 === 1 ? '❄' : ''}</span>
      ))}
    </div>
  );
}

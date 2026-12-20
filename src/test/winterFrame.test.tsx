import { render } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import WinterFrame, { WinterGarland } from '@/components/WinterFrame';
import WinterSnow from '@/components/WinterSnow';

describe('Shared EconNotes winter atmosphere', () => {
  it('renders exactly one global garland and a limited, inaccessible world snow layer', () => {
    const { container } = render(<WinterFrame />);
    expect(container.querySelectorAll('.econ-winter-garland-global')).toHaveLength(1);
    expect(container.querySelectorAll('.econ-winter-garland-wire')).toHaveLength(1);
    expect(container.querySelectorAll('.econ-winter-snow-world .econ-winter-flake')).toHaveLength(24);
    expect(container.querySelector('.econ-winter-frame')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('keeps local menu and content decorations separate from the continuous strand', () => {
    const { container } = render(<><WinterGarland menu /><WinterSnow placement="menu" /><WinterSnow placement="hero" /></>);
    expect(container.querySelectorAll('.econ-winter-garland-global')).toHaveLength(0);
    expect(container.querySelectorAll('.econ-winter-garland-menu')).toHaveLength(1);
    expect(container.querySelectorAll('.econ-winter-snow-menu .econ-winter-flake')).toHaveLength(12);
    expect(container.querySelectorAll('.econ-winter-snow-hero .econ-winter-flake')).toHaveLength(12);
  });
});

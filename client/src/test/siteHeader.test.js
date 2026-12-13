import { describe, expect, it } from 'vitest';
import { pickActiveSection } from '../components/landing/SiteHeader.jsx';

describe('pickActiveSection', () => {
  const at = (...tops) => tops.map((top, i) => ({ id: `s${i}`, top }));

  it('is null while every section is still below the header line', () => {
    expect(pickActiveSection(at(400, 900), 120)).toBeNull();
  });

  it('picks the last section that has scrolled past the line', () => {
    expect(pickActiveSection(at(-500, 80, 700), 120)).toBe('s1');
  });
});

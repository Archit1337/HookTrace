import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FACTS, framesToLock, HeroFacts, scrambleFrame } from '../components/landing/HeroFacts.jsx';

describe('scrambleFrame', () => {
  const zero = () => 0; // always picks '0'

  it('is all random before the row starts', () => {
    expect(scrambleFrame('HMAC', -5, zero)).toBe('0000');
  });

  it('locks characters left to right as frames pass', () => {
    expect(scrambleFrame('HMAC', 0, zero)).toBe('0000');
    expect(scrambleFrame('HMAC', 3, zero)).toBe('H000');
    expect(scrambleFrame('HMAC', 7, zero)).toBe('HM00');
  });

  it('shows the real value once every character has locked', () => {
    expect(scrambleFrame('HMAC', framesToLock('HMAC'), zero)).toBe('HMAC');
    expect(scrambleFrame('#n', framesToLock('#n'), zero)).toBe('#n');
  });
});

describe('HeroFacts', () => {
  it('gives screen readers the real values while they are scrambling', () => {
    render(<HeroFacts />);
    for (const [value, label] of FACTS) {
      expect(screen.getByText(value, { selector: '.sr-only' })).toBeTruthy();
      expect(screen.getByText(label)).toBeTruthy();
    }
  });
});

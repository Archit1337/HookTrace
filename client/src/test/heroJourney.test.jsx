import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { HeroFacts } from '../components/landing/HeroFacts.jsx';
import { DeliveryReceipt } from '../components/landing/DeliveryReceipt.jsx';
import { DepartureBoard, flapFrame, settleStep } from '../components/landing/DepartureBoard.jsx';
import { FACT_STAGE, factsLit, lineProgress, scrollFractionFor, STAGES, stageAt } from '../components/landing/heroJourney.js';

describe('hero journey', () => {
  it('has no stage before the first one and ends at the successful replay', () => {
    expect(stageAt(0)).toBe(-1);
    expect(STAGES[stageAt(1)].status).toBe('200 DELIVERED');
  });

  it('switches stage exactly at each stage position, in order', () => {
    STAGES.forEach((s, i) => {
      expect(stageAt(s.at)).toBe(i);
      expect(stageAt(s.at - 0.001)).toBe(i - 1);
    });
  });

  it('lights the four facts in journey order, #n only at the end', () => {
    expect([-1, 0, 1, 2, 3, 4].map(factsLit)).toEqual([0, 1, 2, 2, 3, 4]);
  });

  it('finishes the line before the end of the scroll and clamps', () => {
    expect(lineProgress(0.85)).toBe(1);
    expect(lineProgress(2)).toBe(1);
    expect(lineProgress(-1)).toBe(0);
  });
});

describe('flapFrame', () => {
  const zero = () => 0; // always picks 'A'

  it('shows blank flaps before starting and never flips a space', () => {
    expect(flapFrame('ON IT', -1, zero)).toBe('     ');
    expect(flapFrame('A B', 0, zero)[1]).toBe(' ');
  });

  it('settles characters left to right', () => {
    expect(flapFrame('503', settleStep(0), zero)).toBe('5AA');
    expect(flapFrame('503', settleStep(2), zero)).toBe('503');
  });
});

describe('DepartureBoard', () => {
  it('shows SCHEDULED for rows the journey has not reached', () => {
    render(<DepartureBoard stage={1} />);
    expect(screen.getAllByText('SCHEDULED')).toHaveLength(STAGES.length - 2);
    expect(screen.getByText('HMAC VERIFIED', { selector: '.sr-only' })).toBeTruthy();
  });

  it('gives screen readers the real headline and every status once finished', () => {
    render(<DepartureBoard />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('EVERY DELIVERY,');
    for (const s of STAGES) expect(screen.getByText(s.status, { selector: '.sr-only' })).toBeTruthy();
    expect(screen.queryByText('SCHEDULED')).toBeNull();
  });
});

describe('DeliveryReceipt', () => {
  it('prints only the reached lines and keeps the actions usable', () => {
    render(<DeliveryReceipt stage={0} actions={<button type="button">Start recording</button>} />);
    const steps = within(screen.getByRole('list', { name: 'Delivery steps' }));
    expect(steps.getAllByRole('listitem')).toHaveLength(1); // the rest are hidden placeholders
    expect(screen.getByRole('button', { name: 'Start recording' })).toBeTruthy();
  });
});

describe('jumping to a step', () => {
  it('scrolls to a point that lands exactly on each stage', () => {
    expect(scrollFractionFor(-1)).toBe(0);
    STAGES.forEach((_, i) => expect(stageAt(lineProgress(scrollFractionFor(i)))).toBe(i));
  });

  it('maps each fact to the stage that lights it', () => {
    FACT_STAGE.forEach((stage, fact) => {
      expect(factsLit(stage)).toBeGreaterThan(fact);
      expect(factsLit(stage - 1)).toBeLessThanOrEqual(fact);
    });
  });

  it('board rows, printed receipt lines and fact tags call onSelect with their step', () => {
    const onSelect = vi.fn();
    render(
      <>
        <DepartureBoard stage={2} onSelect={onSelect} />
        <DeliveryReceipt stage={2} onSelect={onSelect} />
        <HeroFacts row onSelect={onSelect} />
      </>,
    );
    // every board row is a jump target, reached or not; receipt lines only once printed
    expect(screen.getAllByRole('button', { name: 'Go to step 5: 200 DELIVERED' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Go to step 3: 503 DELAYED' })).toHaveLength(2);
    fireEvent.click(screen.getAllByRole('button', { name: 'Go to step 3: 503 DELAYED' })[1]);
    expect(onSelect).toHaveBeenLastCalledWith(2);
    fireEvent.click(screen.getByRole('button', { name: 'Go to the step that shows 409' }));
    expect(onSelect).toHaveBeenLastCalledWith(2); // HeroFacts reports the fact index; the page maps it with FACT_STAGE
  });
});

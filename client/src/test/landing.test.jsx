import { fireEvent, render, screen } from '@testing-library/react';
import { act } from 'react';
import { describe, expect, test, vi } from 'vitest';
import { buildTape, FEATURED, FlightRecorder } from '../components/landing/FlightRecorder.jsx';
import { ANATOMY, RequestAnatomy } from '../components/landing/RequestAnatomy.jsx';
import { formatTimecode, RecTimecode, SignalTrace } from '../components/landing/SignalHeadline.jsx';

describe('landing flight recorder', () => {
  test('the sample tape is deterministic and leaves room around the featured ticks', () => {
    const a = buildTape();
    const b = buildTape();
    expect(a).toEqual(b); // same seed → identical picture on every load
    for (const t of a) {
      expect(Math.abs(t.x - FEATURED.failure.x)).toBeGreaterThanOrEqual(2.2);
      expect(Math.abs(t.x - FEATURED.replay.x)).toBeGreaterThanOrEqual(2.2);
    }
  });

  test('is labelled as sample data and the readout follows the hovered tick', () => {
    render(<FlightRecorder />);
    expect(screen.getByText(/sample data, not live/)).toBeTruthy();
    // default readout tells the failure → replay story
    expect(screen.getByText(/#2 replayed 200/)).toBeTruthy();

    const failure = screen.getByRole('button', { name: /attempt 1, HTTP 503/ });
    fireEvent.focus(failure);
    expect(screen.getByText(/#1 failed 503/)).toBeTruthy();
    expect(screen.queryByText(/#2 replayed 200/)).toBeNull();

    fireEvent.blur(failure);
    expect(screen.getByText(/#2 replayed 200/)).toBeTruthy();
  });
});

describe('landing request anatomy', () => {
  test('renders one numbered step per part, with the rejection codes', () => {
    render(<RequestAnatomy />);
    const steps = screen.getAllByRole('listitem');
    expect(steps).toHaveLength(ANATOMY.length);
    expect(screen.getByText('else 401')).toBeTruthy(); // bad signature
    expect(screen.getByText('else 404 · 403')).toBeTruthy(); // unknown / paused endpoint
  });

  test('focusing a step highlights it', () => {
    render(<RequestAnatomy />);
    const steps = screen.getAllByRole('listitem');
    fireEvent.focus(steps[1]);
    expect(steps[1].getAttribute('data-active')).toBe('true');
    expect(steps[0].getAttribute('data-active')).toBeNull();
  });
});

describe('landing signal headline', () => {
  test('formats elapsed time as HH:MM:SS:FF at 25 frames per second', () => {
    expect(formatTimecode(0)).toBe('00:00:00:00');
    expect(formatTimecode(40)).toBe('00:00:00:01'); // one frame = 40 ms
    expect(formatTimecode(754_160)).toBe('00:12:34:04');
    expect(formatTimecode(3_600_000)).toBe('01:00:00:00');
    expect(formatTimecode(-5)).toBe('00:00:00:00');
  });

  test('the REC timecode counts up from when the page opened', () => {
    vi.useFakeTimers();
    try {
      render(<RecTimecode />);
      expect(screen.getByTestId('timecode').textContent).toBe('00:00:00:00');
      act(() => vi.advanceTimersByTime(2000));
      expect(screen.getByTestId('timecode').textContent).toMatch(/^00:00:0[12]:/);
    } finally {
      vi.useRealTimers();
    }
  });

  test('the signal trace marks the failed attempt and the successful replay', () => {
    render(<SignalTrace />);
    expect(screen.getByText('503 · attempt #1')).toBeTruthy();
    expect(screen.getByText('replay #2 · 200')).toBeTruthy();
  });
});

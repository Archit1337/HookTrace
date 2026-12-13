import { render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { Delta } from '../components/common/ui.jsx';
import { useNewIds } from '../components/dashboard/Widgets.jsx';
import { EventFilters, StatusTabs } from '../components/events/EventFilters.jsx';
import { PreferencesProvider, usePreferences } from '../context/PreferencesContext.jsx';
import { nodeSnippet, powershellCommand } from '../utils/samples.js';

describe('Delta (period-over-period change)', () => {
  test('a rise is green when "up" is good and red when "down" is good', () => {
    const { container, rerender } = render(<Delta current={120} previous={100} goodWhen="up" />);
    expect(screen.getByText('20%')).toBeTruthy();
    expect(container.querySelector('.text-ok')).not.toBeNull();

    rerender(<Delta current={120} previous={100} goodWhen="down" />);
    expect(container.querySelector('.text-fail')).not.toBeNull();
  });

  test('points mode reports the absolute difference in percentage points', () => {
    render(<Delta current={92.5} previous={90} mode="points" />);
    expect(screen.getByText('2.5 pts')).toBeTruthy();
  });

  test('handles a zero or missing previous period without dividing by zero', () => {
    const { rerender } = render(<Delta current={5} previous={0} />);
    expect(screen.getByText('new this period')).toBeTruthy();
    rerender(<Delta current={5} previous={null} />);
    expect(screen.getByText('no earlier data')).toBeTruthy();
  });
});

describe('event explorer filters', () => {
  test('status tabs show counts and report the chosen status', async () => {
    const onChange = vi.fn();
    render(<StatusTabs value="" counts={{ all: 9, success: 6, failed: 3, pending: 0, processing: 0 }} onChange={onChange} />);
    expect(screen.getByRole('tab', { name: /All/ }).getAttribute('aria-selected')).toBe('true');
    await userEvent.click(screen.getByRole('tab', { name: /Failed/ }));
    expect(onChange).toHaveBeenCalledWith('failed');
  });

  test('active filters appear as removable chips', async () => {
    const onChange = vi.fn();
    render(
      <EventFilters
        filters={{ eventType: 'payment.failed', endpoint: 'ep_1' }}
        onChange={onChange}
        endpoints={[{ id: 'ep_1', name: 'Payments' }]}
        eventTypes={['payment.failed']}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Remove filter endpoint: Payments' }));
    expect(onChange).toHaveBeenCalledWith({ endpoint: '' });
    await userEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(onChange).toHaveBeenLastCalledWith({ q: '', endpoint: '', eventType: '', range: '', from: '', to: '' });
  });
});

describe('theme preference', () => {
  function ThemeProbe() {
    const { resolvedTheme, setTheme } = usePreferences();
    return <button onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>{resolvedTheme}</button>;
  }

  test('switching theme updates <html data-theme> and is remembered', async () => {
    localStorage.clear();
    render(<PreferencesProvider><ThemeProbe /></PreferencesProvider>);
    await userEvent.click(screen.getByRole('button', { name: 'light' }));
    expect(screen.getByRole('button', { name: 'dark' })).toBeTruthy();
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('ht-theme')).toBe('dark');
  });
});

describe('integration snippets', () => {
  const url = 'http://localhost:5000/api/webhooks/ep_x';

  test('PowerShell snippet escapes single quotes and signs when required', () => {
    const cmd = powershellCommand(url, { note: "it's" }, { signed: true });
    expect(cmd).toContain(`$body = '{"note":"it''s"}'`);
    expect(cmd).toContain('HMACSHA256');
    expect(cmd).toContain("'X-HookTrace-Signature' = $sig");
    expect(cmd).toContain(`-Uri '${url}'`);
  });

  test('Node.js snippet only imports crypto when signing', () => {
    expect(nodeSnippet(url, { a: 1 })).not.toContain('createHmac');
    const signed = nodeSnippet(url, { a: 1 }, { signed: true, simulate: 'fail' });
    expect(signed).toContain("createHmac('sha256', process.env.HOOKTRACE_SECRET)");
    expect(signed).toContain("'X-HookTrace-Simulate': 'fail'");
  });
});

describe('useNewIds (row flash for newly arrived events)', () => {
  test('the first load and a change of filters are baselines; only later arrivals are new', () => {
    const { result, rerender } = renderHook(({ ids, scope }) => useNewIds(ids, scope), { initialProps: { ids: [], scope: undefined } });
    rerender({ ids: ['a', 'b'], scope: 'all' }); // data arrives after an empty first render
    expect([...result.current]).toEqual([]);
    rerender({ ids: ['c', 'a', 'b'], scope: 'all' }); // live refresh brings a new event
    expect([...result.current]).toEqual(['c']);
    rerender({ ids: ['x', 'y'], scope: 'failed' }); // switching filters is not "new"
    expect([...result.current]).toEqual([]);
  });
});

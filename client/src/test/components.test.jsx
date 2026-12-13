import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import { JsonViewer, HeadersTable } from '../components/common/JsonViewer.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { EmptyState, ErrorState } from '../components/common/States.jsx';

describe('StatusBadge', () => {
  test.each([
    ['success', 'Success'],
    ['failed', 'Failed'],
    ['pending', 'Pending'],
    ['processing', 'Processing'],
  ])('renders %s as "%s"', (status, label) => {
    render(<StatusBadge status={status} />);
    expect(screen.getByText(label)).toBeTruthy();
  });
});

describe('JsonViewer', () => {
  test('renders keys and values of nested payloads', () => {
    render(<JsonViewer data={{ event: 'payment.success', amount: 2000, meta: { paid: true } }} />);
    expect(screen.getByText('"payment.success"')).toBeTruthy();
    expect(screen.getByText('2000')).toBeTruthy();
    expect(screen.getByText('true')).toBeTruthy();
  });

  test('renders untrusted HTML in payloads as text, never as markup (XSS-safe)', () => {
    const { container } = render(<JsonViewer data={{ note: '<img src=x onerror="alert(1)">' }} />);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('"<img src=x onerror="alert(1)">"')).toBeTruthy();
  });

  test('collapses and expands objects', async () => {
    render(<JsonViewer data={{ outer: { inner: 'hidden-value' } }} defaultExpandDepth={1} />);
    expect(screen.queryByText('"hidden-value"')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Expand' }));
    expect(screen.getByText('"hidden-value"')).toBeTruthy();
  });
});

describe('HeadersTable', () => {
  test('shows each header and styles redacted values', () => {
    render(<HeadersTable headers={{ 'content-type': 'application/json', authorization: '[REDACTED]' }} />);
    expect(screen.getByText('content-type')).toBeTruthy();
    expect(screen.getByText('[REDACTED]').className).toContain('italic');
  });
});

describe('State components', () => {
  test('ErrorState shows the message and calls onRetry', async () => {
    let retried = 0;
    render(<ErrorState error={new Error('Server unreachable')} onRetry={() => { retried += 1; }} />);
    expect(screen.getByText('Server unreachable')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(retried).toBe(1);
  });

  test('EmptyState renders title, description and action', () => {
    render(<EmptyState title="Nothing here" description="Add something" action={<button>Add</button>} />);
    expect(screen.getByText('Nothing here')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add' })).toBeTruthy();
  });
});

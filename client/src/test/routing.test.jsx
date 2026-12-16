import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import App from '../App.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { PreferencesProvider } from '../context/PreferencesContext.jsx';
import { ToastProvider } from '../context/ToastContext.jsx';

// Replace the real API module so these tests don't need a running backend.
vi.mock('../services/hooktrace.js', () => ({
  EVENTS_CHANGED: 'hooktrace:events-changed',
  authApi: { me: vi.fn() },
  endpointsApi: { list: vi.fn() },
  eventsApi: { stats: vi.fn(), list: vi.fn(), types: vi.fn() },
  demoApi: {},
  systemApi: { health: vi.fn().mockResolvedValue({ status: 'ok', database: 'connected', uptimeSeconds: 5, latencyMs: 3 }) },
  sendTestWebhook: vi.fn(),
}));

const { authApi, eventsApi } = await import('../services/hooktrace.js');

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <PreferencesProvider>
        <ToastProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ToastProvider>
      </PreferencesProvider>
    </MemoryRouter>,
  );
}

describe('route protection', () => {
  beforeEach(() => vi.clearAllMocks());

  test('an anonymous user opening /dashboard is redirected to the login page', async () => {
    authApi.me.mockRejectedValue(Object.assign(new Error('Authentication required'), { status: 401 }));
    renderAt('/dashboard');
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeTruthy();
  });

  test('a logged-in user sees the dashboard with statistics from the API', { timeout: 15000 }, async () => {
    authApi.me.mockResolvedValue({ user: { id: '1', name: 'Asha Dev', email: 'a@test.dev', createdAt: new Date().toISOString() } });
    eventsApi.stats.mockResolvedValue({
      range: '7d',
      totals: { total: 0, success: 0, failed: 0, pending: 0, successRate: null, recoveredByReplay: 0, avgDurationMs: null },
      timeline: [],
      byEventType: [],
      byEndpoint: [],
      recentEvents: [],
      recentFailures: [],
    });
    renderAt('/dashboard');
    expect(await screen.findByRole('heading', { level: 1, name: /, Asha$/ }, { timeout: 8000 })).toBeTruthy();
    expect(await screen.findByText('No webhook events yet')).toBeTruthy();
    expect(eventsApi.stats).toHaveBeenCalledWith('7d');
  });
});

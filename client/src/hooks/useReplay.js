import { useCallback, useState } from 'react';
import { useToast } from '../context/ToastContext.jsx';
import { eventsApi } from '../services/hooktrace.js';

/**
 * Replays a failed event and reports the outcome with a toast. Shared by the
 * event page, the explorer preview and the dashboard failure queue.
 * Resolves to the updated event, or null when the replay was refused.
 */
export function useReplay() {
  const toast = useToast();
  const [replayingId, setReplayingId] = useState(null);

  const replay = useCallback(
    async (eventId) => {
      setReplayingId(eventId);
      try {
        const { event } = await eventsApi.replay(eventId);
        const attempt = event.attempts.at(-1);
        if (event.status === 'success') toast.success('Replay succeeded', `${eventId} · attempt #${attempt.attemptNumber} → ${attempt.responseStatus}`);
        else toast.error('Replay failed again', attempt.errorMessage);
        return event;
      } catch (err) {
        toast.error('Replay not possible', err.message);
        return null;
      } finally {
        setReplayingId(null);
      }
    },
    [toast],
  );

  return { replay, replayingId };
}

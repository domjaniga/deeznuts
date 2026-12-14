import { useServices } from '../app/services';
import { useAppState } from '../app/state';
import { useAsync } from '../app/useAsync';

/** Shown on an empty page when the other kind of games (cash or tournament) has sessions, so data never looks lost. */
export function OtherModeHint() {
  const { storage } = useServices();
  const { settings, dataVersion } = useAppState();
  const other = settings.mode === 'cash' ? 'tournament' : 'cash';
  const count = useAsync(
    async () => (await storage.sessions.all()).filter((s) => s.type === other).length,
    [storage, dataVersion, other],
  );
  const n = count.data ?? 0;
  if (n === 0) return null;
  return (
    <p>
      You have {n} {other} session{n === 1 ? '' : 's'}. Use the switch at the top of the sidebar to
      show {other === 'cash' ? 'cash games' : 'tournaments'}.
    </p>
  );
}

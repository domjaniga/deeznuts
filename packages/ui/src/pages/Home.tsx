import { useServices } from '../app/services';
import { Link } from '../app/router';
import { useAppState } from '../app/state';
import { useAsync } from '../app/useAsync';
import { ImportReport } from '../components/ImportReport';

export function Home() {
  const { storage } = useServices();
  const { folders, importing, runImport, lastReport, grantAccess, dataVersion } = useAppState();
  const counts = useAsync(
    async () => ({ hands: await storage.hands.count(), sessions: await storage.sessions.count() }),
    [storage, dataVersion],
  );
  const hasData = (counts.data?.hands ?? 0) > 0;
  const flagged = useAsync(
    async () =>
      new Set((await storage.flags.all()).filter((f) => f.ruleId !== '_done').map((f) => f.handId))
        .size,
    [storage, dataVersion],
  );
  return (
    <>
      <h1>Home</h1>
      <p className="lead">Study tool for finished hands. Nothing here reads a live table.</p>
      {counts.data && (
        <p>
          {counts.data.hands} hands in {counts.data.sessions} sessions.
        </p>
      )}
      {folders.length === 0 ? (
        <p>
          Start by choosing the folder your poker client writes hand histories to:{' '}
          <Link to="/settings">Choose a hand history folder</Link>.
        </p>
      ) : (
        <p>
          <button type="button" onClick={() => void runImport()} disabled={importing}>
            {importing ? 'Importing…' : 'Import hand histories'}
          </button>
        </p>
      )}
      {hasData && (
        <p>
          <Link to="/sessions">Review your sessions</Link>
          {(flagged.data ?? 0) > 0 && (
            <>
              {' '}
              · <Link to="/study">{flagged.data} hands to study</Link>
            </>
          )}
        </p>
      )}
      <p>
        <Link to="/train">Start a warm-up</Link> before you play.
      </p>
      {lastReport && (
        <ImportReport report={lastReport} onGrantAccess={(id) => void grantAccess(id)} />
      )}
    </>
  );
}

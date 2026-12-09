import type { FileReport, ImportReport as Report } from '@felt/platform';

const STATUS_TEXT: Record<FileReport['status'], string> = {
  imported: 'Imported',
  unchanged: 'Unchanged',
  'in-use': 'Still in use',
  unsupported: 'Unsupported',
  error: 'Error',
};

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What an import did, file by file (plan M2.4, test I10). */
export function ImportReport({
  report,
  onGrantAccess,
}: {
  report: Report;
  onGrantAccess?: (folderId: string) => void;
}) {
  const warnings = report.files.flatMap((f) => f.warnings.map((w) => ({ path: f.path, text: w })));
  return (
    <section className="import-report" aria-label="Import report">
      <p role="status">
        Read {plural(report.filesImported, 'file')}: {plural(report.handsAdded, 'hand')} added,{' '}
        {report.duplicates} already stored, {plural(report.warnings, 'warning')}.{' '}
        {report.filesSkipped > 0 && `${plural(report.filesSkipped, 'file')} skipped.`}
      </p>
      {report.foldersNeedingAccess.map((f) => (
        <p key={f.id} className="notice">
          Access to “{f.label}” has expired.{' '}
          <button type="button" onClick={() => onGrantAccess?.(f.id)}>
            Grant access again: {f.label}
          </button>
        </p>
      ))}
      <table>
        <thead>
          <tr>
            <th>File</th>
            <th>Result</th>
            <th>Hands added</th>
            <th>Note</th>
          </tr>
        </thead>
        <tbody>
          {report.files.map((f) => (
            <tr key={f.path} data-status={f.status}>
              <td>{f.path}</td>
              <td>{STATUS_TEXT[f.status]}</td>
              <td>{f.handsAdded}</td>
              <td>{f.reason ?? (f.duplicates > 0 ? `${f.duplicates} already stored` : '')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {warnings.length > 0 && (
        <details>
          <summary>Parser warnings ({warnings.length})</summary>
          <ul>
            {warnings.map((w, i) => (
              <li key={i}>
                {w.path}: {w.text}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

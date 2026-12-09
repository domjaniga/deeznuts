import { useState } from 'react';
import { deleteAllData, exportData, importData, unavailableMessage } from '@felt/platform';
import { useServices } from '../app/services';
import { useAppState } from '../app/state';
import { downloadText } from '../browser';
import { ImportReport } from '../components/ImportReport';

export function Settings() {
  const { storage, capabilities } = useServices();
  const state = useAppState();
  const { settings } = state;
  const [name, setName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [message, setMessage] = useState('');

  const addName = async (): Promise<void> => {
    const next = name.trim();
    if (next === '') return;
    setName('');
    await state.setHeroNames([...settings.heroNames, next]);
  };

  const exportAll = async (anonymise: boolean): Promise<void> => {
    downloadText(
      anonymise ? 'felt-export-anonymised.json' : 'felt-export.json',
      await exportData(storage, { anonymise }),
    );
  };

  const importFile = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    try {
      await importData(storage, await file.text());
      state.refresh();
      setMessage('Data imported.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Import failed.');
    }
  };

  return (
    <>
      <h1>Settings</h1>

      <section>
        <h2>Hand history folders</h2>
        {state.folders.length === 0 && <p>No folder chosen yet.</p>}
        <ul>
          {state.folders.map((f) => (
            <li key={f.id}>
              <span>{f.label}</span>{' '}
              <button
                type="button"
                aria-label={`Remove folder ${f.label}`}
                onClick={() => void state.removeFolder(f.id)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
        {capabilities.folderPicker ? (
          <button type="button" onClick={() => void state.addFolder()}>
            Add folder
          </button>
        ) : (
          <p className="notice">{unavailableMessage('folderPicker')}</p>
        )}
        <p>
          <button
            type="button"
            onClick={() => void state.runImport()}
            disabled={state.importing || state.folders.length === 0}
          >
            {state.importing ? 'Importing…' : 'Rescan now'}
          </button>
        </p>
        {state.lastReport && (
          <ImportReport
            report={state.lastReport}
            onGrantAccess={(id) => void state.grantAccess(id)}
          />
        )}
      </section>

      <section>
        <h2>You</h2>
        <p>Every nickname you play under. Hands are matched to you by these names.</p>
        <ul>
          {settings.heroNames.map((n) => (
            <li key={n}>
              {n}{' '}
              <button
                type="button"
                aria-label={`Remove nickname ${n}`}
                onClick={() => void state.setHeroNames(settings.heroNames.filter((x) => x !== n))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
        <label>
          Hero nickname{' '}
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void addName()}
          />
        </label>{' '}
        <button type="button" onClick={() => void addName()}>
          Add nickname
        </button>
      </section>

      <section>
        <h2>Display</h2>
        <fieldset>
          <legend>Amounts</legend>
          <label>
            <input
              type="radio"
              name="unit"
              checked={settings.unit === 'bb'}
              onChange={() => void state.updateSettings({ unit: 'bb' })}
            />{' '}
            Big blinds
          </label>{' '}
          <label>
            <input
              type="radio"
              name="unit"
              checked={settings.unit === 'money'}
              onChange={() => void state.updateSettings({ unit: 'money' })}
            />{' '}
            Money
          </label>
        </fieldset>
        <fieldset>
          <legend>Games</legend>
          <label>
            <input
              type="radio"
              name="mode"
              checked={settings.mode === 'cash'}
              onChange={() => void state.updateSettings({ mode: 'cash' })}
            />{' '}
            Cash
          </label>{' '}
          <label>
            <input
              type="radio"
              name="mode"
              checked={settings.mode === 'tournament'}
              onChange={() => void state.updateSettings({ mode: 'tournament' })}
            />{' '}
            Tournaments
          </label>
        </fieldset>
        <label>
          Auto-rescan{' '}
          <select
            value={settings.autoRescanMinutes}
            onChange={(e) =>
              void state.updateSettings({ autoRescanMinutes: Number(e.target.value) })
            }
          >
            <option value={0}>Off</option>
            <option value={5}>Every 5 minutes</option>
            <option value={10}>Every 10 minutes</option>
            <option value={30}>Every 30 minutes</option>
          </select>
        </label>
        {capabilities.folderWatcher === false && (
          <p className="hint">
            New files are picked up when you press “Rescan now” or while auto-rescan is on and this
            page is open.
          </p>
        )}
      </section>

      <section>
        <h2>Your data</h2>
        <p>Everything is stored in this browser only. Nothing is sent anywhere.</p>
        <p>
          <button type="button" onClick={() => void exportAll(false)}>
            Export all data
          </button>{' '}
          <button type="button" onClick={() => void exportAll(true)}>
            Export anonymised
          </button>
        </p>
        <p className="hint">
          The anonymised export leaves out names, table names, ids, notes and settings.
        </p>
        <label>
          Import data file{' '}
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => void importFile(e.target.files?.[0])}
          />
        </label>
        {message && <p role="status">{message}</p>}
        <p>
          <button type="button" className="danger" onClick={() => setConfirmDelete(true)}>
            Delete all data
          </button>
        </p>
        {confirmDelete && (
          <div role="alertdialog" aria-label="Delete all data" className="dialog">
            <p>
              This removes every session, hand, note and setting stored in this browser. It cannot
              be undone. Export first if unsure.
            </p>
            <button
              type="button"
              className="danger"
              onClick={() =>
                void deleteAllData(storage).then(() => {
                  setConfirmDelete(false);
                  state.refresh();
                  setMessage('All data deleted.');
                })
              }
            >
              Delete everything
            </button>{' '}
            <button type="button" onClick={() => setConfirmDelete(false)}>
              Cancel
            </button>
          </div>
        )}
      </section>
    </>
  );
}

import { render, screen, waitFor } from '@testing-library/react';
import {
  MemoryFileSystem,
  MemoryFolder,
  MemoryStorage,
  importFolders,
  webCapabilities,
} from '@felt/platform';
import f1 from '../../core/tests/fixtures/anonymised/fixture-1.xml?raw';
import f2 from '../../core/tests/fixtures/anonymised/fixture-2.xml?raw';
import f4 from '../../core/tests/fixtures/anonymised/fixture-4.xml?raw';
import { App } from '../src/app/App';

export const FILES = [
  { name: 'fixture-1.xml', text: f1, hands: 15, dealt: 14, net: -12, bb: 2 },
  { name: 'fixture-2.xml', text: f2, hands: 36, dealt: 35, net: 255, bb: 4 },
  { name: 'fixture-4.xml', text: f4, hands: 110, dealt: 102, net: -808, bb: 4 },
] as const;

export const makeFolder = () =>
  new MemoryFolder(
    'f1',
    'Tables',
    FILES.map((f) => ({ name: f.name, content: f.text, lastModified: 1_000 })),
  );

export interface Options {
  route?: string;
  /** Import the fixtures into storage before the app starts. */
  imported?: boolean;
  /** Start with the folder already granted. */
  folderGranted?: boolean;
}

export async function setup(options: Options = {}) {
  const storage = new MemoryStorage();
  const folder = makeFolder();
  const fileSystem = new MemoryFileSystem([folder]);
  if (options.imported || options.folderGranted) await fileSystem.pickFolder();
  if (options.imported) await importFolders(storage, [folder], { heroNames: [] });
  window.location.hash = options.route ?? '#/';
  const services = {
    storage,
    fileSystem,
    capabilities: webCapabilities({ showDirectoryPicker: () => 0 }),
  };
  const view = render(<App services={services} />);
  await screen.findByRole('navigation', { name: 'Main' });
  return { storage, fileSystem, folder, services, ...view };
}

export { screen, waitFor };

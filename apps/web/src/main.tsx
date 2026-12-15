import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createWebAccess, openDexieStorage, webCapabilities, WebFileSystem } from '@felt/platform';
import { App } from '@felt/ui';
import '@felt/ui/styles.css';

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root not found');
const root = createRoot(container);

// Everything lives in this browser (IndexedDB); the only network use is loading these files.
openDexieStorage('felt-lab').then(
  (storage) =>
    root.render(
      <StrictMode>
        <App
          services={{
            storage,
            fileSystem: new WebFileSystem(),
            capabilities: webCapabilities(window),
            access: createWebAccess(),
          }}
        />
      </StrictMode>,
    ),
  (error: unknown) => {
    container.textContent = `Could not open the local database: ${error instanceof Error ? error.message : String(error)}`;
  },
);

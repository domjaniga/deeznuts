import { describe, expect, it } from 'vitest';
import { unavailableMessage, webCapabilities } from '../src/capabilities';

describe('PL4: capabilities', () => {
  it('a browser with the folder picker can pick folders but cannot watch them', () => {
    const caps = webCapabilities({ showDirectoryPicker: () => undefined });
    expect(caps.folderPicker).toBe(true);
    expect(caps.folderWatcher).toBe(false);
  });

  it('a browser without the folder picker (Firefox, Safari) falls back to file upload', () => {
    const caps = webCapabilities({});
    expect(caps.folderPicker).toBe(false);
    expect(caps.fileUpload).toBe(true);
  });

  it('keeps secrets out of the web view', () => {
    expect(webCapabilities({}).secureSecrets).toBe(false);
  });

  it('reports notifications only when the browser has them', () => {
    expect(webCapabilities({ Notification: class {} }).notifications).toBe(true);
    expect(webCapabilities({}).notifications).toBe(false);
  });

  it('explains every missing capability in plain words instead of crashing', () => {
    const caps = webCapabilities({});
    for (const name of [
      'folderPicker',
      'folderWatcher',
      'secureSecrets',
      'notifications',
    ] as const) {
      expect(unavailableMessage(name).length).toBeGreaterThan(10);
    }
    expect(caps).toBeTruthy();
  });
});

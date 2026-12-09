/**
 * What the current target can do (test PL4). Features check this and hide or adapt themselves
 * instead of crashing on a target that lacks a capability.
 */
export interface Capabilities {
  /** Pick a folder once and re-scan it later (File System Access API, Tauri). */
  folderPicker: boolean;
  /** Be told when a file changes (desktop only). */
  folderWatcher: boolean;
  /** Pick single files from a normal file dialog. */
  fileUpload: boolean;
  /** Keep an API key in an OS keychain. */
  secureSecrets: boolean;
  notifications: boolean;
}

export type CapabilityName = keyof Capabilities;

/** The subset of browser globals the check looks at, so it can be tested without a browser. */
export interface WebEnvironment {
  showDirectoryPicker?: unknown;
  Notification?: unknown;
}

export function webCapabilities(env: WebEnvironment): Capabilities {
  return {
    folderPicker: typeof env.showDirectoryPicker === 'function',
    folderWatcher: false,
    fileUpload: true,
    secureSecrets: false,
    notifications: env.Notification !== undefined,
  };
}

const MESSAGES: Record<CapabilityName, string> = {
  folderPicker:
    'This browser cannot remember a folder. Use Chrome or Edge, or pick files by hand each time.',
  folderWatcher: 'Automatic import of new files needs the desktop app. Use "Rescan" instead.',
  fileUpload: 'This device cannot open a file dialog.',
  secureSecrets:
    'Your API key cannot be stored safely in a browser. The desktop app keeps it in the system keychain.',
  notifications: 'This browser does not support notifications.',
};

export function unavailableMessage(name: CapabilityName): string {
  return MESSAGES[name];
}

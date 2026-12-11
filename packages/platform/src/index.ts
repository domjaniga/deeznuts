// @felt/platform: storage, files, secrets, notifications and AI transport interfaces (M2.0),
// their web implementations, and the data services built on them (import, export, settings).
export * from './storage';
export * from './files';
export * from './services';
export * from './capabilities';
export { MemoryStorage } from './memory/memoryStorage';
export { openDexieStorage, SCHEMA_VERSIONS } from './dexie/dexieStorage';
export * from './store/importer';
export { MemoryFolder } from './memory/memoryFiles';
export * from './store/settings';
export * from './store/exportImport';
export * from './web/webFileSystem';
export { MemoryFileSystem } from './memory/memoryFileSystem';
export * from './store/flags';
export * from './ai/provider';
export * from './ai/settings';
export { AnthropicBrowserProvider, toAiError } from './ai/anthropic';

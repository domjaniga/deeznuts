import { MemoryStorage } from '../src/memory/memoryStorage';
import { runStorageSuite } from './storageSuite';

runStorageSuite('memory', () => Promise.resolve(new MemoryStorage()));

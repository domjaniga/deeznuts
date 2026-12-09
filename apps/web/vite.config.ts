import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Static build that runs offline (test T5): no external requests at runtime.
export default defineConfig({
  plugins: [react()],
  build: { target: 'es2022' },
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Static build that runs offline (test T5): no external requests at runtime.
// `base: './'` makes every asset link relative, so the same build works at the site root, in the
// Windows release zip and under a sub-path such as https://<user>.github.io/<repo>/.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { target: 'es2022' },
});

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { port: 5173, strictPort: true, fs: { allow: ['..'] } },
  worker: { format: 'es' },
  build: { target: 'safari17', outDir: 'dist', sourcemap: false, chunkSizeWarningLimit: 4000 },
});

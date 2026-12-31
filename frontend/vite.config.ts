import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],

  server: { host: "localhost", port: 3000, strictPort: true, proxy: { "/api": { target: "http://127.0.0.1:4000", changeOrigin: false } } },
  preview: { port: 3000, proxy: { "/api": { target: "http://127.0.0.1:4000", changeOrigin: false } } },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});

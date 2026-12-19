import { defineConfig } from 'vite';

// In development the game (Vite, port 5173) forwards /api requests to the game server (port 8787).
export default defineConfig({
  server: { proxy: { '/api': 'http://127.0.0.1:8787' } },
});

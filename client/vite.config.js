import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// macOS uses port 5000 for AirPlay. Run with PORT=5050 to move both the API and this proxy.
const api = `http://localhost:${process.env.PORT || 5000}`;

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': api,
      '/uploads': api,
    },
  },
});

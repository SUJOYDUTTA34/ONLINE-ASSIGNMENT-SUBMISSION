import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import {defineConfig} from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(({ mode }) => {
  const isMobileBuild = mode === 'mobile';
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'exclude-apk-from-mobile-bundle',
        closeBundle() {
          if (!isMobileBuild) return;
          const mobileDownloadsDir = path.resolve(__dirname, 'dist-mobile', 'downloads');
          if (fs.existsSync(mobileDownloadsDir)) {
            fs.rmSync(mobileDownloadsDir, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://localhost:3000',
          changeOrigin: true,
        },
      },
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    preview: {
      port: 4173,
      proxy: {
        '/api': {
          target: 'http://localhost:3000',
          changeOrigin: true,
        },
      },
    },
  };
});

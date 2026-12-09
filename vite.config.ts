import 'dotenv/config';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import {createAuthApi} from './server/authApi.js';
import {createWorkspaceApi} from './server/workspaceApi.js';
import {createAiExcelImportApi} from './server/aiExcelImportApi.js';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'autotds-auth-api',
        configureServer(server) {
          server.middlewares.use(createAuthApi());
          server.middlewares.use(createWorkspaceApi());
          server.middlewares.use(createAiExcelImportApi());
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      host: process.env.HOST || '0.0.0.0',
      port: Number(process.env.VITE_PORT || 5173),
      allowedHosts: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

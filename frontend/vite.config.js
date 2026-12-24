import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: { target: 'es2019', outDir: 'build', cssCodeSplit: false, assetsInlineLimit: 2048 },
  ssr: { noExternal: ['react-router-dom', '@fortawesome/free-solid-svg-icons', '@fortawesome/free-regular-svg-icons', '@fortawesome/free-brands-svg-icons'] },
});

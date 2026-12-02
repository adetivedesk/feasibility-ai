import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' lets the built app open from any folder or static host.
export default defineConfig({ plugins: [react()], base: './' });

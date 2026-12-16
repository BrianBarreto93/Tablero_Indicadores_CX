// Compila a UN solo HTML (JS, CSS, fuente y banner adentro) en compilado/. Es la plantilla: etl/construir.py le mete datos.js
// y escribe ../tablero/Facilidad_Satisfaccion.html, autocontenido para Avanza. compilado/ va a git: el ETL no necesita Node.
import fs from 'node:fs';
import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {viteSingleFile} from 'vite-plugin-singlefile';

const DATOS = new URL('../tablero/datos.js', import.meta.url);

export default defineConfig({
  plugins: [
    react(),
    viteSingleFile(),
    // En desarrollo (npm run dev) sirve el datos.js real del tablero
    {name: 'datos', configureServer: (s) => s.middlewares.use('/datos.js', (_, res) => { res.setHeader('Content-Type', 'text/javascript'); res.end(fs.readFileSync(DATOS)); })},
  ],
  base: './',
  publicDir: false,
  server: {port: 8891, host: true},
  build: {
    outDir: 'compilado',
    target: 'es2017',            // Tableau incrusta con un Chromium viejo: sin ?. ni ?? en la salida
    rollupOptions: {input: 'tablero.html'},
  },
});

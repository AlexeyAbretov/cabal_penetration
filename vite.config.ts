import path from 'node:path';
import { defineConfig } from 'vite';
import { cabalPwa } from './pwa';

// mode android — npm run build:android, её забирает оболочка APK.
// mode desktop — build:electron и build:webview, окна Windows.
// Манифест и service worker туда не пишутся: файлы уже внутри оболочки.
// Полигон range.html в эти сборки не входит.
export default defineConfig(({ mode }) => {
  const shell = mode === 'android' || mode === 'desktop';
  return {
    // Относительные пути: один dist открывается и с корня GitHub Pages, и из
    // /0.1/.
    // Манифест и service worker считают адреса так же. В одиночный HTML они не
    // входят.
    base: './',
    server: {
      port: 5173,
      strictPort: true,
    },
    plugins: shell ? [] : [cabalPwa()],
    build: shell
      ? {}
      : {
          rollupOptions: {
            input: {
              main: path.resolve(__dirname, 'index.html'),
              range: path.resolve(__dirname, 'range.html'),
            },
          },
        },
  };
});

// Оболочка Android: Capacitor кладёт собранную игру из dist в WebView.
// Номер в имени APK берётся из package.json, не отсюда.
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cabalpenetration.game',
  appName: 'Cabal',
  webDir: 'dist',
  backgroundColor: '#000000',
  android: {
    backgroundColor: '#000000',
  },
};

export default config;

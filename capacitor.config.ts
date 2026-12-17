import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mohammedalkhafaji.workshop',
  appName: 'ورشة الكهربائي',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#181c22',
    allowMixedContent: true,
  },
};

export default config;

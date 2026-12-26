import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.lightplus.kahrabji',
  appName: 'كهربجي',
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

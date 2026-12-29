import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.protocolocinza.portovelho3d',
  appName: 'Protocolo Cinza 3D',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#070b12',
    allowMixedContent: true,
  },
  plugins: {
    ScreenOrientation: {
      orientation: 'landscape',
    },
  },
};

export default config;

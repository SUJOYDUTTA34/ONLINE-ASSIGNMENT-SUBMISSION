import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'edu.scholaris.portal',
  appName: 'Scholaris',
  webDir: 'dist-mobile',
  backgroundColor: '#0B091E',
  server: {
    errorPath: 'offline.html',
    androidScheme: 'https',
    hostname: 'localhost',
  },
  android: {
    allowMixedContent: false,
    captureInput: false,
    initialFocus: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 3000,
      launchAutoHide: false,
      launchFadeOutDuration: 250,
      backgroundColor: '#0B091E',
      showSpinner: false,
    },
    StatusBar: {
      overlaysWebView: true,
      style: 'DARK',
      backgroundColor: '#0B091E',
    },
    SystemBars: {
      insetsHandling: 'css',
    },
  },
};

export default config;

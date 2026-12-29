import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.vaishnavkk.chaibrief',
  appName: 'ChaiBrief',
  webDir: 'dist',
  backgroundColor: '#F6F1E7',
  android: {
    allowMixedContent: false,
    backgroundColor: '#F6F1E7',
  },
};

export default config;

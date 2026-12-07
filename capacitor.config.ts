import type { CapacitorConfig } from '@capacitor/cli';

// Android and iOS apps wrap the same build (dist/) that the website serves.
const config: CapacitorConfig = {
  appId: 'io.github.hamza1740.readwithme',
  appName: 'Read With Me',
  webDir: 'dist',
  backgroundColor: '#faf7f0',
};

export default config;

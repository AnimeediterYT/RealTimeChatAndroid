import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.dropchat.app',
  appName: 'Bubble Chat',
  webDir: 'out',
  server: {
    androidScheme: 'https',
  },
}

export default config

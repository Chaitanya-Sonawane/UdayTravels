import type { CapacitorConfig } from '@capacitor/cli'

const serverUrl = process.env.CAP_SERVER_URL || 'https://uday-travels.vercel.app/driver'
const allowCleartext = process.env.CAP_ALLOW_CLEARTEXT === 'true' || serverUrl.startsWith('http://')

const config: CapacitorConfig = {
  appId: 'com.udaytravels.driver',
  appName: 'Uday Driver',
  webDir: 'www',
  server: {
    url: serverUrl,
    cleartext: allowCleartext,
    errorPath: 'error.html',
    allowNavigation: [
      'uday-travels.vercel.app',
      '*.vercel.app',
      'udaytravels.com',
      '*.udaytravels.com',
      '*.firebaseapp.com',
    ],
  },
  android: {
    backgroundColor: '#0A0C18',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: process.env.NODE_ENV !== 'production',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#0A0C18',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: true,
      spinnerColor: '#F8B018',
    },
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#0A0C18',
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
}

export default config

import type { CapacitorConfig } from '@capacitor/cli'

const serverUrl = process.env.CAP_SERVER_URL || 'https://uday-travels.vercel.app'
const allowCleartext = process.env.CAP_ALLOW_CLEARTEXT === 'true' || serverUrl.startsWith('http://')

const config: CapacitorConfig = {
  appId: 'com.udaytravels.customer',
  appName: 'Uday Travels',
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
      'checkout.razorpay.com',
      'api.razorpay.com',
      '*.razorpay.com',
      '*.firebaseapp.com',
      'accounts.google.com',
    ],
  },
  android: {
    backgroundColor: '#F7F7F5',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: process.env.NODE_ENV !== 'production',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1000,
      launchAutoHide: true,
      backgroundColor: '#FFFFFF',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: true,
      spinnerColor: '#F8B018',
    },
    StatusBar: {
      overlaysWebView: false,
      style: 'LIGHT',
      backgroundColor: '#FFFFFF',
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
}

export default config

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
    backgroundColor: '#FBF9F3',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: process.env.NODE_ENV !== 'production',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#FBF9F3',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: true,
      spinnerColor: '#D97706',
    },
    StatusBar: {
      overlaysWebView: false,
      style: 'LIGHT',
      backgroundColor: '#FBF9F3',
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
}

export default config

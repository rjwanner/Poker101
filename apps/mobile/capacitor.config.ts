import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.holdemlab.app",
  appName: "HoldemLab",
  webDir: "../web/out",
  ios: {
    contentInset: "never",
    backgroundColor: "#0e1217",
    preferredContentMode: "mobile",
    limitsNavigationsToAppBoundDomains: false,
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 600,
      backgroundColor: "#0e1217",
      showSpinner: false,
    },
    StatusBar: {
      style: "DARK",
      backgroundColor: "#0e1217",
    },
  },
};

export default config;

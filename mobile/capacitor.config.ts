import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "fun.betterbyte.piaogen",
  appName: "票根",
  webDir: "www",
  backgroundColor: "#FAF9F5",
  appendUserAgent: "PiaogenApp",
  server: {
    url: "https://bills.betterbyte.fun",
    cleartext: false,
    errorPath: "offline.html",
    allowNavigation: ["bills.betterbyte.fun"],
  },
  android: {
    backgroundColor: "#FAF9F5",
    allowMixedContent: false,
    adjustMarginsForEdgeToEdge: "auto",
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 0,
      launchAutoHide: true,
      backgroundColor: "#FAF9F5",
      showSpinner: false,
    },
  },
};

export default config;

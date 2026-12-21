import type { CapacitorConfig } from "@capacitor/cli";

// Offline app: no server.url and no remote content. Everything ships inside the bundle.
const config: CapacitorConfig = {
  appId: "com.rootshubh.flatleaf",
  appName: "Flatleaf",
  webDir: "dist",
  // Logging would copy document names into the device log.
  loggingBehavior: "none",
  android: { allowMixedContent: false },
  plugins: { SystemBars: { style: "LIGHT" } },
};

export default config;

import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.seki999.cet4visualvocabulary",
  appName: "CET-4 Visual Vocabulary",
  webDir: "dist",
  android: {
    allowMixedContent: false,
  },
};

export default config;

import { APP_VERSION } from "../lib/version.js";

// Always visible, including on the login page: the live-verification protocol looks for this text.
export default function VersionFooter() {
  return <footer id="app-version">App Version: {APP_VERSION}</footer>;
}

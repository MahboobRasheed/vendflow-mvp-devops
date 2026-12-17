// Injected at build time from the repository's VERSION file (see docker/frontend.Dockerfile). Shown in the page footer.
export const APP_VERSION = import.meta.env.VITE_APP_VERSION || "dev";

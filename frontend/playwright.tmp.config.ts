import base from "./playwright.config";

// Temporary: Playwright's own browser is missing on this machine.
export default {
  ...base,
  projects: base.projects?.map((project) => ({
    ...project,
    use: { ...project.use, channel: "chrome" },
  })),
};

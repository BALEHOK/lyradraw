// Every layer can import its own files. The lists allow additional layers.
const layers = {
  contracts: [],
  core: ["contracts"],
  session: ["contracts", "core"],
  storage: ["contracts"],
  mcp: ["contracts"],
  ui: [],
  editor: ["contracts", "ui"],
  "desktop/main": ["contracts", "session", "storage", "mcp"],
  "desktop/preload": ["contracts"],
  "desktop/renderer": ["contracts", "editor"],
  tests: ["contracts", "core", "session", "storage", "mcp", "ui", "editor"],
};

const source = (...names) => `^src/(${names.join("|")})/`;
const packages = (...names) => `(^|/)node_modules/(${names.join("|")})(/|$)`;

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  allowedSeverity: "error",
  allowed: [
    { from: { path: source("tests") }, to: { path: "^diagrams/lyradraw\\.json$" } },
    ...Object.entries(layers).map(([layer, dependencies]) => ({
      from: { path: source(layer) },
      to: { path: source(layer, ...dependencies) },
    })),
    {
      from: { path: source(...Object.keys(layers)) },
      to: { path: "(^|/)node_modules/" },
    },
    // The main process supplies file operations to the JSON adapter.
    { from: { path: source("desktop/main") }, to: { dependencyTypes: ["core"] } },
  ],
  forbidden: [
    {
      name: "no-cycles",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "resolve-all-imports",
      severity: "error",
      from: {},
      to: { couldNotResolve: true },
    },
    {
      name: "electron-only-in-main-and-preload",
      severity: "error",
      from: { pathNot: source("desktop/main", "desktop/preload") },
      to: { path: packages("electron", "@electron") },
    },
    {
      name: "ui-libraries-only-in-the-view",
      severity: "error",
      from: { pathNot: source("editor", "ui", "desktop/renderer", "tests") },
      to: { path: packages("react", "react-dom", "@xyflow", "roughjs", "zustand") },
    },
    {
      name: "mcp-sdk-only-in-the-adapter-and-tests",
      severity: "error",
      from: { pathNot: source("mcp", "tests") },
      to: { path: packages("@modelcontextprotocol") },
    },
  ],
  options: {
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default"],
    },
    doNotFollow: { path: "(^|/)node_modules/" },
    tsPreCompilationDeps: true,
  },
};

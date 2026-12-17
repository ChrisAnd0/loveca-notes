import { defineConfig } from "vitest/config";

// Tests sit next to the code they test: *.test.ts for plain logic, *.test.tsx for
// React components.
//
// Tests run in plain Node by default (fast). A component test needs a fake browser
// DOM, so it opts in with this comment as its first line:
//   // @vitest-environment jsdom
//
// No @vitejs/plugin-react: Vite 8 compiles JSX itself, following tsconfig's
// "jsx": "react-jsx". (The plugin's main extra is hot reload for a Vite dev server,
// which we don't use; installing it also hits an npm peer-dependency conflict
// with shadcn's Babel 7.)
export default defineConfig({
  resolve: { tsconfigPaths: true }, // resolves the "@/..." imports from tsconfig.json
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
  },
});

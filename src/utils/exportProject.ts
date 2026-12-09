import { detectDependencies } from "./sandpackUtils";

type ProjectFile = string | { content?: string };

type ExportProject = {
  name?: string;
  files: Record<string, ProjectFile>;
};

export async function exportProjectZip(
  project: ExportProject | null,
): Promise<void> {
  if (!project) return;

  try {
    const JSZip = (await import("jszip")).default;
    const { saveAs } = await import("file-saver");

    const zip = new JSZip();

    // Normalize project files first
    const normalizePath = (path: string) =>
      `/${path.replace(/\\/g, "/").replace(/^\/+/, "")}`;

    const fileMap: Record<string, string> = {};

    for (const [rawPath, content] of Object.entries(project.files)) {
      const path = normalizePath(rawPath);

      fileMap[path] =
        typeof content === "string" ? content : content?.content || "";
    }

    const hasJavaScriptEntry =
      Boolean(fileMap["/App.js"]) || Boolean(fileMap["/App.jsx"]);

    const isTypeScriptProject =
      !hasJavaScriptEntry &&
      Object.keys(fileMap).some((path) => /\.(ts|tsx)$/i.test(path));

    const wrongExtension = isTypeScriptProject
      ? /\.(js|jsx)$/i
      : /\.(ts|tsx)$/i;

    for (const path of Object.keys(fileMap)) {
      if (wrongExtension.test(path)) {
        delete fileMap[path];
      }
    }

    const entryFile = isTypeScriptProject ? "index.tsx" : "index.jsx";

    // Detect dependencies
    const detectedDeps = detectDependencies(fileMap);

    const devDependencies: Record<string, string> = {
      "@vitejs/plugin-react": "^4.2.0",
      vite: "^5.0.0",
      tailwindcss: "^3.4.0",
      autoprefixer: "^10.4.0",
      postcss: "^8.4.0",
    };

    const scripts: Record<string, string> = {
      dev: "vite",
      build: "vite build",
      preview: "vite preview",
    };

    if (isTypeScriptProject) {
      devDependencies.typescript = "^5.4.5";
      devDependencies["@types/react"] = "^18.2.79";
      devDependencies["@types/react-dom"] = "^18.2.25";
      scripts.typecheck = "tsc --noEmit";
    }

    // Add package.json
    zip.file(
      "package.json",
      JSON.stringify(
        {
          name: (project.name || "my-website")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-"),
          private: true,
          version: "0.1.0",
          type: "module",
          scripts,
          dependencies: {
            react: "^18.2.0",
            "react-dom": "^18.2.0",
            ...detectedDeps,
          },
          devDependencies,
        },
        null,
        2,
      ),
    );

    // Add vite.config.js
    const viteConfig = isTypeScriptProject
      ? `import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
});
`
      : `import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  esbuild: {
    loader: "jsx",
    include: /src\\/.*\\.jsx?$/,
    exclude: [],
  },
});
`;

    zip.file("vite.config.js", viteConfig);

    // Add tsconfig.json for TypeScript projects
    if (isTypeScriptProject) {
      zip.file(
        "tsconfig.json",
        JSON.stringify(
          {
            compilerOptions: {
              target: "ES2020",
              lib: ["ES2020", "DOM", "DOM.Iterable"],
              module: "ESNext",
              moduleResolution: "Bundler",
              jsx: "react-jsx",
              strict: true,
              noEmit: true,
              skipLibCheck: true,
              isolatedModules: true,
              resolveJsonModule: true,
              esModuleInterop: true,
              allowSyntheticDefaultImports: true,
              forceConsistentCasingInFileNames: true,
              types: ["vite/client"],
            },
            include: ["src"],
          },
          null,
          2,
        ),
      );
    }

    // Add index.html
    zip.file(
      "index.html",
      `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${project.name || "My Website"}</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="/src/${entryFile}"></script>
</body>
</html>
`,
    );

    // Add src/index.jsx or src/index.tsx
    zip.file(
      `src/${entryFile}`,
      `import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Root element was not found");
}

createRoot(rootElement).render(<App />);
`,
    );

    // Add project files
    for (const [path, content] of Object.entries(fileMap)) {
      const cleanPath = path.startsWith("/") ? path.slice(1) : path;

      zip.file(`src/${cleanPath}`, content);
    }

    // Generate ZIP
    const blob = await zip.generateAsync({ type: "blob" });

    const fileName = `${(project.name || "website")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")}.zip`;

    saveAs(blob, fileName);
  } catch (error) {
    console.error("Export project error:", error);
  }
}

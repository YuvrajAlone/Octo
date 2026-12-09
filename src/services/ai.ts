import { ChatOpenAI } from "@langchain/openai";
import pMap from "p-map";
import {
  FileCodeSchema,
  FilePlanSchema,
  RevisionResultSchema,
  type FilePlan,
  type PlannedFile,
} from "./aiSchema";
import {
  buildFileCodeSystem,
  FILE_PLAN_SYSTEM,
  REVISE_SYSTEM,
} from "./prompts";
import { normalizeContent } from "./contentNormalizer";
import { validateAndFixCode, validateRevisionContent } from "./codeValidator";

const MAX_CONCURRENCY = parseInt(process.env.AI_MAX_CONCURRENCY || "6", 10);

const model = new ChatOpenAI({
  model: "gpt-6-luna",
  apiKey: process.env.OPENAI_API_KEY,
});

type RevisionManifestFile = {
  path: string;
  hash: string;
  size: number;
};

type RevisionMessage = {
  role: string;
  content: string;
};

async function generateSingleFile(
  file: PlannedFile,
  allFiles: FilePlan["files"],
  prompt: string,
  alreadyGeneratedFiles: Record<string, string>,
) {
  const systemPrompt = buildFileCodeSystem(allFiles, alreadyGeneratedFiles);

  const userMsg = `Project: ${prompt}\n\nWrite the complete code for: ${file.path}\nPurpose: ${file.description}`;

  const result = await model
    .withStructuredOutput(FileCodeSchema)
    .withRetry({ stopAfterAttempt: 3 })
    .invoke([
      {
        role: "system",
        content: systemPrompt,
      },
      {
        role: "user",
        content: userMsg,
      },
    ]);

  const normalizedCode = normalizeContent(result.code);

  if (!normalizedCode || !normalizedCode.trim()) {
    throw new Error(`Empty code generated for ${file.path}`);
  }

  const validation = validateAndFixCode(normalizedCode, file.path, {
    allPlannedFiles: allFiles,
  });

  if (validation.warnings?.length) {
    console.warn(`Warnings for ${file.path}:`, validation.warnings);
  }

  return {
    path: file.path,
    code: validation.code ?? normalizedCode,
  };
}

export async function generateProject(
  prompt: string,
  callbacks: {
    onPlan?: (plan: any) => void | Promise<void>;
    onFileStart?: (path: string) => void | Promise<void>;
    onFileComplete?: (path: string, code: string) => void | Promise<void>;
  } = {},
) {
  // Generate file plan
  const plan = await model
    .withStructuredOutput(FilePlanSchema)
    .withRetry({ stopAfterAttempt: 3 })
    .invoke([
      {
        role: "system",
        content: FILE_PLAN_SYSTEM,
      },
      {
        role: "user",
        content: prompt,
      },
    ]);

  // Determine project language and remove mixed files
  const normalizePath = (path: string) =>
    `/${path.replace(/\\/g, "/").replace(/^\/+/, "")}`;

  const normalizedFiles = plan.files.map((file) => ({
    ...file,
    path: normalizePath(file.path),
  }));

  const hasJavaScriptEntry = normalizedFiles.some((file) =>
    /^\/App\.(js|jsx)$/i.test(file.path),
  );

  const isTypeScript =
    !hasJavaScriptEntry &&
    normalizedFiles.some((file) => /\.(ts|tsx)$/i.test(file.path));

  const wrongSourceExtension = isTypeScript ? /\.(js|jsx)$/i : /\.(ts|tsx)$/i;

  plan.files = normalizedFiles.filter((file) => {
    if (wrongSourceExtension.test(file.path)) {
      return false;
    }

    if (!isTypeScript && /^\/tsconfig\.json$/i.test(file.path)) {
      return false;
    }

    return true;
  });

  const appPath = isTypeScript ? "/App.tsx" : "/App.js";

  // Ensure the correct entry file exists
  if (!plan.files.some((file) => file.path === appPath)) {
    plan.files.unshift({
      path: appPath,
      description: "Main application entry point",
      exports: "default App",
      imports: ["./styles.css"],
    });
  }

  // Ensure CSS exists
  if (!plan.files.some((file) => file.path === "/styles.css")) {
    plan.files.push({
      path: "/styles.css",
      description: "Global styles for the application",
      exports: "",
      imports: [],
    });
  }

  // Notify plan
  if (callbacks?.onPlan) {
    await callbacks.onPlan(plan);
  }

  const files: Record<string, string> = {};
  let pendingFiles = plan.files.map((f) => ({ ...f }));

  for (let round = 1; round <= 3 && pendingFiles.length > 0; round++) {
    const results = await pMap(
      pendingFiles,
      async (file) => {
        try {
          await callbacks.onFileStart?.(file.path);

          const result = await generateSingleFile(
            file,
            plan.files,
            prompt,
            files,
          );

          return {
            success: true as const,
            file,
            result,
          };
        } catch (error) {
          return {
            success: false as const,
            file,
            error,
          };
        }
      },
      { concurrency: MAX_CONCURRENCY },
    );

    const failedFiles: typeof pendingFiles = [];

    for (const entry of results) {
      if (entry.success) {
        const { path, code } = entry.result;

        const normalizedPath = path.startsWith("/") ? path : `/${path}`;

        files[normalizedPath] = code;

        await callbacks.onFileComplete?.(normalizedPath, code);
      } else {
        console.warn(
          `[AI] File ${entry.file.path} failed in round ${round}: ${
            entry.error instanceof Error ? entry.error.message : entry.error
          }`,
        );

        failedFiles.push(entry.file);
      }
    }

    pendingFiles = failedFiles;
  }

  if (pendingFiles.length > 0) {
    const failedPaths = pendingFiles.map((f) => f.path).join(", ");

    console.error(
      `[AI] Failed to generate ${pendingFiles.length} files after all retry rounds: ${failedPaths}`,
    );

    for (const file of pendingFiles) {
      const path = file.path.startsWith("/") ? file.path : `/${file.path}`;
      const ext = path.split(".").pop()?.toLowerCase();

      // CSS fallback
      if (ext === "css") {
        files[path] = `/* ${file.description} — Generation failed */\n`;
        continue;
      }

      // TypeScript utility fallback (no JSX)
      if (ext === "ts") {
        files[path] =
          `// Generation failed. Please retry.\n` +
          `// Purpose: ${file.description}\n`;
        continue;
      }

      // React component fallback (JS / JSX / TSX)
      if (["js", "jsx", "tsx"].includes(ext ?? "")) {
        files[path] =
          "import React from 'react';\n\n" +
          `// Generation failed. Please retry.\n` +
          `// Purpose: ${file.description}\n\n` +
          "export default function Placeholder() {\n" +
          "  return (\n" +
          "    <div className='p-8 text-center text-zinc-400'>\n" +
          "      <p>Generation failed. Please try again.</p>\n" +
          "    </div>\n" +
          "  );\n" +
          "}\n";
        continue;
      }

      // Unknown file types
      files[path] = `/* Generation failed: ${file.description} */\n`;
    }
  }

  // Verify entry file
  if (!files[appPath]) {
    throw new Error(`Project generation failed: ${appPath} was not generated.`);
  }

  return {
    files,
    description: plan.projectDescription,
  };
}

export async function reviseProject(
  prompt: string,
  manifest: RevisionManifestFile[],
  relevantFiles: Record<string, string>,
  recentMessages: RevisionMessage[],
) {
  const contextParts: string[] = [];

  contextParts.push("## Current Project Files (manifest)");
  contextParts.push("```");

  for (const f of manifest) {
    contextParts.push(`${f.path} (${f.hash}, ${f.size}B)`);
  }

  contextParts.push("```");

  if (Object.keys(relevantFiles).length > 0) {
    contextParts.push("\n## File Contents (for reference)");

    for (const [path, content] of Object.entries(relevantFiles)) {
      contextParts.push(`\n### ${path}\n\`\`\`\n${content}\n\`\`\``);
    }
  }

  if (recentMessages.length > 0) {
    contextParts.push("\n## Recent Conversation");

    for (const msg of recentMessages.slice(-3)) {
      contextParts.push(`${msg.role}: ${msg.content}`);
    }
  }

  contextParts.push(`\n## Revision Request\n${prompt}`);

  console.log("[AI] Revising project...");

  const rawParsed = await model
    .withStructuredOutput(RevisionResultSchema)
    .withRetry({ stopAfterAttempt: 3 })
    .invoke([
      {
        role: "system",
        content: REVISE_SYSTEM,
      },
      {
        role: "user",
        content: contextParts.join("\n"),
      },
    ]);

  const operations = rawParsed.operations.map((op) => {
    const normalizedOp = { ...op };

    if (!normalizedOp.path.startsWith("/")) {
      normalizedOp.path = `/${normalizedOp.path}`;
    }

    if (normalizedOp.content) {
      normalizedOp.content = normalizeContent(normalizedOp.content);
    }

    if (normalizedOp.search) {
      normalizedOp.search = normalizeContent(normalizedOp.search);
    }

    if (normalizedOp.replace) {
      normalizedOp.replace = normalizeContent(normalizedOp.replace);
    }

    if (normalizedOp.op === "create" && normalizedOp.content) {
      const validation = validateRevisionContent(
        normalizedOp.content,
        normalizedOp.path,
        "create",
      );

      normalizedOp.content = validation.content;

      if (validation.warnings.length > 0) {
        console.log(
          `[Validator] Revision Create adjustments for ${normalizedOp.path}:\n  - ${validation.warnings.join("\n  - ")}`,
        );
      }
    } else if (normalizedOp.op === "update" && normalizedOp.replace) {
      const validation = validateRevisionContent(
        normalizedOp.replace,
        normalizedOp.path,
        "update",
      );

      normalizedOp.replace = validation.content;

      if (validation.warnings.length > 0) {
        console.log(
          `[Validator] Revision Update adjustments for ${normalizedOp.path}:\n  - ${validation.warnings.join("\n  - ")}`,
        );
      }
    }

    return normalizedOp;
  });

  return {
    ...rawParsed,
    operations,
  };
}

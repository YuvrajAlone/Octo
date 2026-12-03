import { NextResponse } from "next/server";
import { db } from "@/src/db/index";
import { projects } from "@/src/db/schema";
import { protectRoute } from "@/src/lib/protectRoute";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { generateProject } from "@/src/services/ai";
import type { FilePlan } from "@/src/services/aiSchema";

function hashContent(content: string) {
  return crypto.createHash("md5").update(content).digest("hex").slice(0, 12);
}

type ProjectMessage = {
  role: "assistant" | "user";
  content: string;
  timestamp: Date;
};

type GeneratedFile = {
  content: string;
  hash: string;
};

export async function POST(request: Request) {
  try {
    const user = await protectRoute();

    const { prompt } = await request.json();

    if (!prompt || typeof prompt !== "string") {
      return NextResponse.json(
        { error: "prompt is required" },
        { status: 400 },
      );
    }

    const [project] = await db
      .insert(projects)
      .values({
        name: "Planning project...",
        description: prompt,
        files: {},
        messages: [{ role: "user", content: prompt }],
        ownerId: user.id,
        status: "pending",
        filesPlanned: [],
        filesGenerated: [],
        currentFile: null,
        error: null,
      })
      .returning();

    // Start background generation
    runBackgroundGeneration(project.id.toString(), prompt).catch((err) => {
      console.error(
        `[Background AI] Fatal generation error for project ${project.id}:`,
        err,
      );
    });

    return NextResponse.json(project, { status: 201 });
  } catch (error) {
    console.error("Project creation error:", error);

    return NextResponse.json(
      { error: "Failed to create project" },
      { status: 500 },
    );
  }
}

async function runBackgroundGeneration(
  projectId: string,
  prompt: string,
): Promise<void> {
  try {
    console.log(`[Background AI] Starting generation for project ${projectId}`);

    // Queue database updates to avoid concurrent JSONB overwrites.
    let dbQueue: Promise<void> = Promise.resolve();

    const enqueueDbTask = (task: () => Promise<void>): Promise<void> => {
      const next = dbQueue.then(task);
      dbQueue = next.catch(() => {});
      return next;
    };

    const result = await generateProject(prompt, {
      onPlan: async (plan: FilePlan) => {
        await enqueueDbTask(async () => {
          console.log(
            `[Background AI] Plan created for project ${projectId}. Planned ${plan.files.length} files.`,
          );

          const fileList = plan.files
            .map((file) => `- \`${file.path}\`: ${file.description}`)
            .join("\n");

          const [project] = await db
            .select({ messages: projects.messages })
            .from(projects)
            .where(eq(projects.id, projectId))
            .limit(1);

          if (!project) return;

          const messages = (project.messages || []) as ProjectMessage[];

          messages.push({
            role: "assistant",
            content: `Planned website structure:\n${fileList}`,
            timestamp: new Date(),
          });

          await db
            .update(projects)
            .set({
              name: plan.projectName || "Generated Project",
              status: "generating",
              filesPlanned: plan.files,
              messages,
              updatedAt: new Date(),
            })
            .where(eq(projects.id, projectId));
        });
      },

      onFileStart: async (path) => {
        await enqueueDbTask(async () => {
          console.log(
            `[Background AI] Starting file ${path} for project ${projectId}`,
          );

          await db
            .update(projects)
            .set({
              currentFile: path,
              updatedAt: new Date(),
            })
            .where(eq(projects.id, projectId));
        });
      },

      onFileComplete: async (path, code) => {
        await enqueueDbTask(async () => {
          console.log(
            `[Background AI] Finished file ${path} for project ${projectId}`,
          );

          const [project] = await db
            .select()
            .from(projects)
            .where(eq(projects.id, projectId))
            .limit(1);

          if (!project) return;

          const files = (project.files || {}) as Record<string, GeneratedFile>;

          const filesGenerated = (project.filesGenerated || []) as string[];

          const messages = (project.messages || []) as ProjectMessage[];

          files[path] = {
            content: code,
            hash: hashContent(code),
          };

          if (!filesGenerated.includes(path)) {
            filesGenerated.push(path);
          }

          messages.push({
            role: "assistant",
            content: `Created file "${path}"`,
            timestamp: new Date(),
          });

          await db
            .update(projects)
            .set({
              files,
              filesGenerated,
              messages,
              currentFile:
                project.currentFile === path ? null : project.currentFile,
              updatedAt: new Date(),
            })
            .where(eq(projects.id, projectId));
        });
      },
    });

    // Wait for queued database operations.
    await dbQueue;

    console.log(`[Background AI] Successfully generated project ${projectId}`);

    const [project] = await db
      .select({ messages: projects.messages })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);

    if (project) {
      const messages = (project.messages || []) as ProjectMessage[];

      messages.push({
        role: "assistant",
        content:
          "Website generation complete! You can view and edit the files.",
        timestamp: new Date(),
      });

      await db
        .update(projects)
        .set({
          status: "completed",
          currentFile: null,
          error: null,
          messages,
          updatedAt: new Date(),
        })
        .where(eq(projects.id, projectId));
    }
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);

    console.error(
      `[Background AI] Fatal generation error for project ${projectId}:`,
      err,
    );

    const [project] = await db
      .select({ messages: projects.messages })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);

    if (project) {
      const messages = (project.messages || []) as ProjectMessage[];

      messages.push({
        role: "assistant",
        content: `❌ Generation failed: ${errorMessage}`,
        timestamp: new Date(),
      });

      await db
        .update(projects)
        .set({
          status: "failed",
          error: errorMessage,
          currentFile: null,
          messages,
          updatedAt: new Date(),
        })
        .where(eq(projects.id, projectId));
    }
  }
}

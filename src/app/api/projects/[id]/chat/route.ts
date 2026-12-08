import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/src/db/index";
import { projects } from "@/src/db/schema";
import { protectRoute } from "@/src/lib/protectRoute";
import { reviseProject } from "@/src/services/ai";
import { applyOperations } from "@/src/services/diff";

type StoredFile = {
  content: string;
  hash: string;
};

type StoredFiles = Record<string, StoredFile>;

type ProjectMessage = {
  role: "user" | "assistant";
  content: string;
  timestamp?: string | Date;
};

type RouteContext = {
  params: Promise<{ id: string }>;
};

export function buildManifest(files: StoredFiles) {
  return Object.entries(files).map(([path, entry]) => ({
    path,
    hash: entry.hash,
    size: entry.content.length,
  }));
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  const user = await protectRoute();
  const { prompt } = await request.json();

  if (typeof prompt !== "string" || !prompt.trim()) {
    return NextResponse.json({ error: "prompt is required" }, { status: 400 });
  }

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, id), eq(projects.ownerId, user.id)))
    .limit(1);

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const currentFiles = (project.files ?? {}) as StoredFiles;
  const messages = (project.messages ?? []) as ProjectMessage[];

  messages.push({
    role: "user",
    content: prompt,
    timestamp: new Date(),
  });

  const messagesWithPrompt = messages;

  await db
    .update(projects)
    .set({
      status: "revising",
      messages: messagesWithPrompt,
      updatedAt: new Date(),
    })
    .where(and(eq(projects.id, id), eq(projects.ownerId, user.id)));

  try {
    // Build a compact manifest containing file paths, hashes, and sizes.
    const manifest = buildManifest(currentFiles);

    // Include all file contents so the AI can make accurate revisions.
    const relevantFiles: Record<string, string> = {};

    for (const [path, entry] of Object.entries(currentFiles)) {
      relevantFiles[path] = entry.content;
    }

    // Include the last four messages for conversational context.
    const recentMessages = messagesWithPrompt.slice(-4).map((message) => ({
      role: message.role,
      content: message.content,
    }));

    console.log(
      `[AI] Revising project ${id}: "${prompt.slice(0, 80)}..." ` +
        `(${manifest.length} files, manifest ~${JSON.stringify(manifest).length} chars)`,
    );

    // Ask the AI to generate file operations.
    const result = await reviseProject(
      prompt,
      manifest,
      relevantFiles,
      recentMessages,
    );

    console.log(
      `[AI] Got ${result.operations.length} operations: ${result.description}`,
    );

    // Apply the operations to the existing files.
    const {
      files: updatedFiles,
      applied,
      errors,
    } = applyOperations(currentFiles, result.operations);

    if (errors.length > 0) {
      console.warn("[Diff] Errors applying operations:", errors);
    }

    const assistantMessage =
      result.description +
      (errors.length > 0
        ? `\n\nSome operations failed: ${errors.join(", ")}`
        : "");

    const updatedMessages: ProjectMessage[] = [
      ...messagesWithPrompt,
      {
        role: "assistant",
        content: assistantMessage,
        timestamp: new Date().toISOString(),
      },
    ];

    // Save the revised files and assistant response.
    await db
      .update(projects)
      .set({
        files: updatedFiles,
        messages: updatedMessages,
        status: "completed",
        updatedAt: new Date(),
      })
      .where(and(eq(projects.id, id), eq(projects.ownerId, user.id)));

    // Return file contents in the format expected by the frontend.
    const filesObject: Record<string, string> = {};

    for (const [path, entry] of Object.entries(updatedFiles)) {
      filesObject[path] = entry.content;
    }

    return NextResponse.json({
      id: project.id,
      name: project.name,
      description: project.description,
      files: filesObject,
      messages: updatedMessages,
      status: "completed",
      applied,
      errors,
      aiDescription: result.description,
    });
  } catch (error) {
    console.error("[AI Revision Error]", error);

    await db
      .update(projects)
      .set({
        status: "completed",
        updatedAt: new Date(),
      })
      .where(and(eq(projects.id, id), eq(projects.ownerId, user.id)));

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to process revision request",
      },
      { status: 500 },
    );
  }
}

import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/src/db/index";
import { projects } from "@/src/db/schema";
import { NextResponse } from "next/server";
import { protectRoute } from "@/src/lib/protectRoute";

function hashContent(content: string) {
  return crypto.createHash("md5").update(content).digest("hex").slice(0, 12);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await protectRoute();
    const { id } = await params;
    const { files } = await request.json();

    if (!files || typeof files !== "object") {
      return NextResponse.json(
        { error: "files object is required" },
        { status: 400 },
      );
    }

    const [project] = await db
      .select()
      .from(projects)
      .where(and(eq(projects.id, id), eq(projects.ownerId, user.id)));

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const incomingPaths = Object.keys(files);

    const hasJavaScriptEntry = incomingPaths.some((path) =>
      /(^|\/)App\.(js|jsx)$/i.test(path),
    );

    const isTypeScriptProject =
      !hasJavaScriptEntry &&
      incomingPaths.some((path) => /\.(ts|tsx)$/i.test(path));

    // Rebuild project files map with content & hashes
    const newFiles: Record<string, { content: string; hash: string }> = {};
    for (const [path, content] of Object.entries(files)) {
      if (
        !isTypeScriptProject &&
        (/\.(ts|tsx)$/i.test(path) || /(^|\/)tsconfig\.json$/i.test(path))
      ) {
        continue;
      }

      if (typeof content === "string") {
        newFiles[path] = {
          content,
          hash: hashContent(content),
        };
      }
    }

    await db
      .update(projects)
      .set({
        files: newFiles,
        updatedAt: new Date(),
      })
      .where(eq(projects.id, project.id));

    const filesObj: Record<string, string> = {};
    for (const [path, entry] of Object.entries(newFiles)) {
      filesObj[path] = entry.content;
    }

    return NextResponse.json({
      id: project.id,
      name: project.name,
      description: project.description,
      files: filesObj,
      messages: project.messages,
      createdAt: project.createdAt,
      updatedAt: new Date(),
    });
  } catch (error) {
    console.error("Update project files error:", error);

    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

import { projects } from "@/src/db/schema";
import { db } from "@/src/db/index";
import { protectRoute } from "@/src/lib/protectRoute";
import { eq, and } from "drizzle-orm";
import { NextResponse } from "next/server";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await protectRoute();
    const { id } = await params;

    const [project] = await db
      .select()
      .from(projects)
      .where(and(eq(projects.id, id), eq(projects.ownerId, user.id)));

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const filesObj: Record<string, string> = {};
    for (const [path, entry] of Object.entries(project.files ?? {})) {
      filesObj[path] =
        typeof entry === "string" ? entry : (entry?.content ?? "");
    }

    return NextResponse.json({
      id: project.id,
      name: project.name,
      description: project.description,
      files: filesObj,
      messages: project.messages,
      status: project.status,
      filesPlanned: project.filesPlanned,
      filesGenerated: project.filesGenerated,
      currentFile: project.currentFile,
      error: project.error,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    });
  } catch (error) {
    console.error("Get project error:", error);

    return NextResponse.json(
      { error: "Failed to fetch project" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await protectRoute();
    const { id } = await params;

    const [result] = await db
      .delete(projects)
      .where(and(eq(projects.id, id), eq(projects.ownerId, user.id)))
      .returning({ id: projects.id });

    if (!result) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete project error:", error);

    return NextResponse.json(
      { error: "Failed to delete project" },
      { status: 500 },
    );
  }
}

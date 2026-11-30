import { NextResponse } from "next/server";
import { db } from "@/src/db/index";
import { projects } from "@/src/db/schema";
import { protectRoute } from "@/src/lib/protectRoute";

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
    // runBackgroundGeneration(project.id.toString(), prompt).catch((err)=>{
    //     console.error(`[Background AI] Fatal generation error for project ${project.id}:`, err)
    // })

    return NextResponse.json(project, { status: 201 });
  } catch (error) {
    console.error("Project creation error:", error);

    return NextResponse.json(
      { error: "Failed to create project" },
      { status: 500 },
    );
  }
}

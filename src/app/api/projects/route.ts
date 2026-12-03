import { db } from "@/src/db/index";
import { projects } from "@/src/db/schema";
import { protectRoute } from "@/src/lib/protectRoute";
import { eq, desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { connection } from "next/server";

export async function GET() {
  try {
    await connection();
    const user = await protectRoute();

    const userProjects = await db
      .select({
        id: projects.id,
        name: projects.name,
      })
      .from(projects)
      .where(eq(projects.ownerId, user.id))
      .orderBy(desc(projects.updatedAt));

    return NextResponse.json(userProjects);
  } catch (error) {
    console.error("List projects error:", error);

    return NextResponse.json(
      { error: "Failed to fetch projects" },
      { status: 500 },
    );
  }
}

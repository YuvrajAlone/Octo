import {
  pgTable,
  text,
  timestamp,
  uuid,
  jsonb,
  integer,
  boolean,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  clerkId: text("clerk_id").notNull().unique(),
  name: text("name").notNull().default(""),
  email: text("email").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const projects = pgTable("projects", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull().default("Untitled Project"),
  description: text("description").default(""),
  files: jsonb("files").notNull().default({}),
  messages: jsonb("messages").notNull().default([]),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  status: text("status", {
    enum: ["pending", "generating", "revising", "completed", "failed"],
  })
    .notNull()
    .default("pending"),
  filesPlanned: jsonb("files_planned").notNull().default([]),
  filesGenerated: jsonb("files_generated").notNull().default([]),
  currentFile: text("current_file"),
  error: text("error"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

import { z } from "zod";

export const GenerationResultSchema = z.object({
  files: z.record(z.string(), z.string()),
  description: z.string().default("Generated project"),
});

export const FileOpSchema = z.object({
  op: z.enum(["create", "update", "delete"]),
  path: z.string(),
  content: z.string().nullable(),
  search: z.string().nullable(),
  replace: z.string().nullable(),
});

export const RevisionResultSchema = z.object({
  operations: z.array(FileOpSchema),
  description: z.string().default("Applied revisions"),
});

export const FilePlanSchema = z.object({
  files: z.array(
    z.object({
      path: z.string(),
      description: z.string(),
      exports: z.string().optional().default(""),
      imports: z.array(z.string()).optional().default([]),
    }),
  ),
  projectName: z.string().default("Generated Project"),
  projectDescription: z.string().default("A React project"),
});

export const FileCodeSchema = z.object({
  code: z.string(),
});

export type FilePlan = z.input<typeof FilePlanSchema>;
export type PlannedFile = FilePlan["files"][number];
export type FileOperation = z.infer<typeof FileOpSchema>;

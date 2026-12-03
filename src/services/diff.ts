// import crypto from "crypto";

// export type StoredFile = { content: string; hash: string };
// export type CurrentFiles = Record<string, StoredFile>;
// export type FileOperation =
//   | { op: "create"; path: string; content: string }
//   | { op: "update"; path: string; search: string; replace: string }
//   | { op: "delete"; path: string };

// export function hashContent(content: string): string {
//   return crypto.createHash("md5").update(content).digest("hex").slice(0, 12);
// }

// // Apply AI file operations (create, update, delete) to project files
// export function applyOperations(
//   currentFiles: CurrentFiles,
//   operations: FileOperation[],
// ) {
//   const files = { ...currentFiles };
//   const applied: string[] = [];
//   const errors: string[] = [];

//   for (const op of operations) {
//     try {
//       switch (op.op) {
//         case "create": {
//           if (!op.content) {
//             errors.push(`create ${op.path}: missing content`);
//             break;
//           }
//           files[op.path] = {
//             content: op.content,
//             hash: hashContent(op.content),
//           };
//           applied.push(`created ${op.path}`);
//           break;
//         }

//         case "update": {
//           const existing = files[op.path];
//           if (!existing) {
//             errors.push(`update ${op.path}: file not found`);
//             break;
//           }
//           if (!op.search || op.replace == null) {
//             errors.push(`update ${op.path}: missing search/replace`);
//             break;
//           }

//           const newContent = searchReplace(
//             existing.content,
//             op.search,
//             op.replace,
//           );

//           if (newContent === null) {
//             errors.push(`update ${op.path}: search string not found`);
//             break;
//           }

//           files[op.path] = {
//             content: newContent,
//             hash: hashContent(newContent),
//           };
//           applied.push(`updated ${op.path}`);
//           break;
//         }

//         case "delete": {
//           if (files[op.path]) {
//             delete files[op.path];
//             applied.push(`deleted ${op.path}`);
//           } else {
//             errors.push(`delete ${op.path}: file not found`);
//           }
//           break;
//         }

//         default:
//           errors.push(`unknown op: ${op.op}`);
//       }
//     } catch (err) {
//       const message = err instanceof Error ? err.message : String(err);
//       errors.push(`${op.op} ${op.path}: ${message}`);
//     }
//   }

//   return { files, applied, errors };
// }

// // Search and replace code with fallback whitespace normalization matching
// function searchReplace(
//   content: string,
//   search: string,
//   replace: string,
// ): string | null {
//   // 1. Try exact match
//   if (content.includes(search)) {
//     return content.replace(search, () => replace);
//   }

//   // 2. Try with normalized whitespace (collapse multiple spaces/tabs, trim lines)
//   const normalizeWs = (s: string): string =>
//     s
//       .split("\n")
//       .map((line) => line.replace(/\s+/g, " ").trim())
//       .join("\n")
//       .trim();

//   const normalizedContent = normalizeWs(content);
//   const normalizedSearch = normalizeWs(search);

//   if (normalizedContent.includes(normalizedSearch)) {
//     // Find the original substring by matching line-by-line
//     const searchLines = normalizedSearch.split("\n");
//     const contentLines = content.split("\n");

//     for (let i = 0; i <= contentLines.length - searchLines.length; i++) {
//       let match = true;
//       for (let j = 0; j < searchLines.length; j++) {
//         if (normalizeWs(contentLines[i + j]) !== searchLines[j]) {
//           match = false;
//           break;
//         }
//       }
//       if (match) {
//         const before = contentLines.slice(0, i);
//         const after = contentLines.slice(i + searchLines.length);
//         return [...before, replace, ...after].join("\n");
//       }
//     }
//   }

//   return null;
// }

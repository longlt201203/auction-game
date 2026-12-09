// Loads and validates the clue definitions in src/config/clues.json (once per process).
// `bun run clues:check` validates the file and tries every clue against generated boxes.
import cluesFile from "@/config/clues.json";
import { clueFileSchema, type ClueDefinition } from "@/shared/clues";
import { z } from "zod";

export class ClueConfigError extends Error {}

/** Parses a clues file's contents; throws ClueConfigError listing every problem. */
export function parseClueFile(data: unknown): ClueDefinition[] {
  const parsed = clueFileSchema.safeParse(data);
  if (!parsed.success) {
    throw new ClueConfigError(`Invalid src/config/clues.json:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data.clues as ClueDefinition[];
}

let cached: ClueDefinition[] | null = null;

export function getClueDefinitions(): ClueDefinition[] {
  cached ??= parseClueFile(cluesFile);
  return cached;
}

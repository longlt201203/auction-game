// Loads and validates the buff definitions in src/config/buffs.json (once per process).
// `bun run buffs:check` validates the file and applies every buff to generated boxes.
import buffsFile from "@/config/buffs.json";
import { buffFileSchema, type BuffContent, type BuffDefinition } from "@/shared/buffs";
import { z } from "zod";

export class BuffConfigError extends Error {}

export function parseBuffFile(data: unknown): BuffDefinition[] {
  const parsed = buffFileSchema.safeParse(data);
  if (!parsed.success) throw new BuffConfigError(`Invalid src/config/buffs.json:\n${z.prettifyError(parsed.error)}`);
  return parsed.data.buffs as BuffDefinition[];
}

let cached: BuffDefinition[] | null = null;

export function getBuffDefinitions(): BuffDefinition[] {
  cached ??= parseBuffFile(buffsFile);
  return cached;
}

export function buffContent(def: BuffDefinition): BuffContent {
  return { definitionId: def.id, kind: def.kind, params: def.params, title: def.title, price: def.price } as BuffContent;
}

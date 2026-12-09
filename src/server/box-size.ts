// The box grid size used by box generation (an admin setting). Used by the HTTP API in src/app/api/box-size/.
import { getDb } from "@/server/db";
import { boxSettings } from "@/server/db/schema";
import type { BoxSize } from "@/shared/box-size";
import { DEFAULT_BOX_SIZE } from "@/shared/game-constants";

/** The saved size, or the default when none is saved. */
export function getBoxSize(): BoxSize {
  const row = getDb().select().from(boxSettings).get();
  return row ? { width: row.width, height: row.height } : { ...DEFAULT_BOX_SIZE };
}

/** Callers must validate with boxSizeSchema first. New games use it; running and past games keep their box. */
export function saveBoxSize({ width, height }: BoxSize): BoxSize {
  const updatedAt = new Date();
  getDb()
    .insert(boxSettings)
    .values({ id: 1, width, height, updatedAt })
    .onConflictDoUpdate({ target: boxSettings.id, set: { width, height, updatedAt } })
    .run();
  return getBoxSize();
}

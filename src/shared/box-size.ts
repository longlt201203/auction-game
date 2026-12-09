// Box grid size (an admin setting): validation shared by the admin page and the API.
import { z } from "zod";
import { MAX_BOX_SIDE, MIN_BOX_SIDE } from "./game-constants";

export interface BoxSize {
  width: number;
  height: number;
}

const side = z
  .int("Must be a whole number")
  .min(MIN_BOX_SIDE, `At least ${MIN_BOX_SIDE}`)
  .max(MAX_BOX_SIDE, `At most ${MAX_BOX_SIDE}`);

/** Body of PUT /api/box-size. */
export const boxSizeSchema = z.object({ width: side, height: side });

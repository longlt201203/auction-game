import type { Messages } from "@/i18n/messages/en";
import type { StageView } from "@/shared/game";

/** Short label for the current phase, for headers. */
export function stageLabel(stage: StageView, t: Messages): string {
  const s = t.stages;
  switch (stage.type) {
    case "lobby":
      return s.lobby;
    case "personal_purchase":
      return s.personal_purchase;
    case "shared_reveal":
      return s.shared_reveal;
    case "auction":
      return `${stage.lot.kind === "clue" ? s.clueAuction : s.boxAuction} · ${s.steps[stage.step]}`;
    case "finished":
      return s.finished;
    case "abandoned":
      return s.abandoned;
  }
}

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
      if (stage.lot.kind === "clue") return `${s.clueAuction} · ${s.steps[stage.step]}`;
      return `${s.boxAuction}${stage.lot.part === "whole" ? "" : ` (${t.results.partBadge(stage.lot.part)})`} · ${s.steps[stage.step]}`;
    case "finished":
      return s.finished;
    case "abandoned":
      return s.abandoned;
  }
}

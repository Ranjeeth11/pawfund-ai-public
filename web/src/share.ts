import {campaignCopy} from "./campaign.ts";
import type {Campaign} from "./campaign.ts";

/** This is a fictional handoff only. Never fetch or navigate to the example URL. */
export const demoBeneficiary = "https://example.org/donate";

export function supporterText(campaign: Campaign): string {
  const copy = campaignCopy(campaign);
  return [
    "DEMONSTRATION ONLY — NOT A REAL FUNDRAISING APPEAL",
    "",
    copy.title,
    copy.body,
    copy.goal,
    "",
    "Proposed supporter action: donate through the shelter's own approved donation page.",
    "Fictional demonstration destination (non-payment): " + demoBeneficiary,
    "Before real publication, the shelter must verify and replace this destination.",
    "PawFund does not collect, process or verify donations.",
    "",
    "Attach the downloaded campaign poster. Review all facts and the destination before sharing.",
  ].join("\n");
}

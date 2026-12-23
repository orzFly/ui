import type { ContractParts } from "@orz/ui/names";

// The parts a mail message is drawn from: an app styles them by class, `.orz-mail-message-subject`,
// and turns the look off by its name, `orz({ unstyled: ["mail-message"] })`. An HTML body's
// document, inside its frame, is the sender's and in no contract. Only data and a type: the
// workspace's scripts load it in Node without a build.

/** Every part; none has a dimension. */
export const CONTRACT = {
  "mail-message": {},
  "mail-message-pane": {},
  "mail-message-reading": {},
  "mail-message-unavailable": {},
  "mail-message-error": {},
  "mail-message-error-title": {},
  "mail-message-error-detail": {},

  "mail-message-header": {},
  "mail-message-subject": {},
  "mail-message-no-subject": {},
  "mail-message-byline": {},
  "mail-message-byline-text": {},
  "mail-message-sender-line": {},
  "mail-message-sender": {},
  "mail-message-sender-name": {},
  "mail-message-sender-address": {},
  "mail-message-date": {},
  "mail-message-recipients-line": {},
  "mail-message-recipients": {},
  // Attached to a Button, whose data-slot stays.
  "mail-message-details-toggle": {},
  "mail-message-details": {},
  "mail-message-details-term": {},
  "mail-message-details-value": {},

  "mail-message-format": {},
  "mail-message-no-text": {},
  "mail-message-flowed": {},
  "mail-message-plain": {},
  "mail-message-plain-text": {},
  // What a body's lines hold, thousands of them in a long thread, so neither carries a data-slot.
  "mail-message-quoted": {},
  "mail-message-link": {},
  "mail-message-html": {},
  "mail-message-remote-note": {},
  "mail-message-remote-icon": {},
  "mail-message-html-well": {},
  "mail-message-html-frame": {},
} as const satisfies ContractParts;

/** Every look: MailMessage's, which every part here is drawn by. */
export const LOOKS = ["mail-message"] as const;

/** The look that draws a part, where it is not the part's own name. */
export const LOOK_OF: {
  readonly [P in keyof typeof CONTRACT]?: (typeof LOOKS)[number];
} = {
  "mail-message-pane": "mail-message",
  "mail-message-reading": "mail-message",
  "mail-message-unavailable": "mail-message",
  "mail-message-error": "mail-message",
  "mail-message-error-title": "mail-message",
  "mail-message-error-detail": "mail-message",
  "mail-message-header": "mail-message",
  "mail-message-subject": "mail-message",
  "mail-message-no-subject": "mail-message",
  "mail-message-byline": "mail-message",
  "mail-message-byline-text": "mail-message",
  "mail-message-sender-line": "mail-message",
  "mail-message-sender": "mail-message",
  "mail-message-sender-name": "mail-message",
  "mail-message-sender-address": "mail-message",
  "mail-message-date": "mail-message",
  "mail-message-recipients-line": "mail-message",
  "mail-message-recipients": "mail-message",
  "mail-message-details-toggle": "mail-message",
  "mail-message-details": "mail-message",
  "mail-message-details-term": "mail-message",
  "mail-message-details-value": "mail-message",
  "mail-message-format": "mail-message",
  "mail-message-no-text": "mail-message",
  "mail-message-flowed": "mail-message",
  "mail-message-plain": "mail-message",
  "mail-message-plain-text": "mail-message",
  "mail-message-quoted": "mail-message",
  "mail-message-link": "mail-message",
  "mail-message-html": "mail-message",
  "mail-message-remote-note": "mail-message",
  "mail-message-remote-icon": "mail-message",
  "mail-message-html-well": "mail-message",
  "mail-message-html-frame": "mail-message",
};

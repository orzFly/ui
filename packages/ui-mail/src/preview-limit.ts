/**
 * The largest message `emlContent` reads; past it the viewer offers the download. Measured in
 * headless Chromium on a message that is one base64 attachment: parsing 8 MiB blocked the tab for
 * 0.2 s in its longest task, 16 MiB for 0.3 s, 32 MiB for 0.6 s, well under the 1.5 s that
 * `TEXT_PREVIEW_HARD_MAX_BYTES` allows.
 */
export const MAIL_PREVIEW_MAX_BYTES = 32 * 1024 * 1024;

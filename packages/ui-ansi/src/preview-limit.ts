/**
 * The largest file `ansiContent` or `logContent` previews. The view is virtualised, so the cap is
 * set by the memory a parsed log takes rather than by layout, and sits far above
 * `TEXT_PREVIEW_MAX_BYTES`.
 */
export const ANSI_PREVIEW_MAX_BYTES = 64 * 1024 * 1024;

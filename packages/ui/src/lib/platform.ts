/**
 * Whether the keyboard is an Apple one, which prints Alt as ⌥.
 * `navigator.platform` is deprecated but still the only answer Safari and
 * Firefox give; Chromium's userAgentData comes first where it exists. False
 * on the server.
 */
export function isApplePlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  const data = (navigator as { userAgentData?: { platform?: string } })
    .userAgentData;
  // userAgentData says "macOS", navigator.platform "MacIntel".
  return /mac|iphone|ipad/i.test(data?.platform ?? navigator.platform ?? "");
}

/**
 * Whether the browser is WebKit on a phone or a tablet: every browser on an iPhone or an iPad. By a
 * property it alone knows, as an iPad's Safari gives the user agent of a Mac. False on the server, so
 * what a page renders by it is chosen once it has hydrated.
 */
export function isTouchWebKit(): boolean {
  const knows = (value: string) =>
    globalThis.CSS?.supports?.("-webkit-touch-callout", value) ?? false;
  // The DOM an app's tests run in may say yes to anything.
  return knows("none") && !knows("no-such-value");
}

/** Whether the browser is Firefox, or another of its engine, by a property it alone knows. False on the server. */
export function isFirefox(): boolean {
  const knows = (value: string) =>
    globalThis.CSS?.supports?.("-moz-orient", value) ?? false;
  // The DOM an app's tests run in may say yes to anything.
  return knows("inline") && !knows("no-such-value");
}

// The page size a story asks for through Storybook's viewport global (`globals: { viewport: {
// value: "mobile2" } }`). The manager honours it by sizing the frame the story is drawn in; the
// census, the style probe and visual-check open the bare iframe at a size of their own, so they
// size the page to it themselves, or a phone's form (a menu or a select drawn as a sheet below
// `md`) never draws for them to read.

export interface Size {
  width: number;
  height: number;
}

// Storybook's MINIMAL_VIEWPORTS, which a story's viewport names when its parameters list none.
const MINIMAL: Record<string, Size> = {
  mobile1: { width: 320, height: 568 },
  mobile2: { width: 414, height: 896 },
  tablet: { width: 834, height: 1112 },
  desktop: { width: 1280, height: 1024 },
};

/** Evaluated in a rendered story: the size its viewport global names, or null for none. */
export const STORY_VIEWPORT = `(() => {
  const story = window.__STORYBOOK_PREVIEW__?.currentRender?.story;
  const global = story?.storyGlobals?.viewport;
  const value = typeof global === "string" ? global : global?.value;
  if (!value) return null;
  const listed = story.parameters?.viewport?.options?.[value]?.styles;
  const size = listed
    ? { width: Number.parseFloat(listed.width), height: Number.parseFloat(listed.height) }
    : ${JSON.stringify(MINIMAL)}[value];
  if (!size || !Number.isFinite(size.width) || !Number.isFinite(size.height)) return null;
  return global?.isRotated ? { width: size.height, height: size.width } : size;
})()`;

interface Tab {
  send(method: string, params?: Record<string, unknown>): Promise<unknown>;
  evaluate<T>(expression: string): Promise<T>;
}

const sizes = new WeakMap<Tab, Size>();

/** Sizes the tab's page, unless it already is that size. */
export async function sizeTab(tab: Tab, size: Size): Promise<void> {
  const now = sizes.get(tab);
  if (now && now.width === size.width && now.height === size.height) return;
  await tab.send("Emulation.setDeviceMetricsOverride", {
    width: size.width,
    height: size.height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  sizes.set(tab, size);
}

/**
 * Loads a story at `fallback`'s size, then, if it names a viewport of another size, again at
 * that size: what draws on opening (a sheet a menu opens on load) is decided by the size the
 * page had then. `load` navigates and waits until the story has rendered. Returns the size the
 * story was drawn at.
 */
export async function loadAtStorySize(
  tab: Tab,
  fallback: Size,
  load: () => Promise<void>,
): Promise<Size> {
  await sizeTab(tab, fallback);
  await load();
  const wanted = (await tab.evaluate<Size | null>(STORY_VIEWPORT)) ?? fallback;
  if (wanted.width === fallback.width && wanted.height === fallback.height)
    return fallback;
  await sizeTab(tab, wanted);
  await load();
  return wanted;
}

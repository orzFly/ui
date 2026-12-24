// The page style-probe.ts and contrast-probe.ts read a Storybook story in, and when it is ready.
import type { Cdp } from "./chromium.ts";
import type { Size } from "./story-viewport.ts";

export const delay = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));

/** A page in a context of its own, `size` large, that believes it is focused. */
export async function openTab(cdp: Cdp, size: Size) {
  // A context per tab, as visual-check.ts keeps: tabs on one origin share a theme store.
  const { browserContextId } = await cdp.send<{ browserContextId: string }>(
    "Target.createBrowserContext",
  );
  const { targetId } = await cdp.send<{ targetId: string }>(
    "Target.createTarget",
    { url: "about:blank", browserContextId },
  );
  const { sessionId } = await cdp.send<{ sessionId: string }>(
    "Target.attachToTarget",
    { targetId, flatten: true },
  );
  const send = <T = Record<string, unknown>>(
    method: string,
    params?: Record<string, unknown>,
  ) => cdp.send<T>(method, params, sessionId);
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: size.width,
    height: size.height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  const evaluate = async <T>(expression: string): Promise<T> => {
    const { result, exceptionDetails } = await send<{
      result: { value: T };
      exceptionDetails?: { text: string; exception?: { description?: string } };
    }>("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) {
      throw new Error(
        exceptionDetails.exception?.description ?? exceptionDetails.text,
      );
    }
    return result.value;
  };
  return {
    send,
    evaluate,
    close: () => cdp.send("Target.disposeBrowserContext", { browserContextId }),
  };
}
export type Tab = Awaited<ReturnType<typeof openTab>>;

// Storybook's own render phases; a story is ready once its render, and any play function, is over.
export const READY = `(() => {
  const phase = window.__STORYBOOK_PREVIEW__?.currentRender?.phase;
  return ["completed", "finished", "errored", "aborted"].includes(phase) ||
    document.body?.classList.contains("sb-show-errordisplay") === true;
})()`;

// Every running animation jumps to its end, a transition a forced state started included, so
// what is read is where the state comes to rest; one that never ends is dropped.
export const SETTLE = `(() => {
  for (const animation of document.getAnimations()) {
    const timing = animation.effect?.getComputedTiming();
    if (timing && timing.iterations !== Infinity) animation.finish();
    else animation.cancel();
  }
  return true;
})()`;

/** Asks the page until `expression` is true; an error reading `timeout` after 30 seconds. */
export async function waitFor(tab: Tab, expression: string, timeout: string) {
  const start = Date.now();
  while (!(await tab.evaluate<boolean>(expression))) {
    if (Date.now() - start > 30_000) throw new Error(timeout);
    await delay(50);
  }
}

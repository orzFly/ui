import type { ReactRenderer } from "@storybook/react";
import {
  applyDecorators,
  decorators,
} from "@storybook/react/entry-preview-docs";
import { createElement, type ReactElement, useRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SNIPPET_RENDERED } from "storybook/internal/docs-tools";
import type { StoryContext } from "storybook/internal/types";
import {
  addons,
  applyHooks,
  HooksContext,
  mockChannel,
} from "storybook/preview-api";
import { describe, expect, it } from "vitest";
import { jsxSourceOptions } from "../.storybook/jsx-source.ts";
import { withOneRender } from "../.storybook/one-render.tsx";

/**
 * Renders a story through Storybook's own JSX decorator, and the preview's when `own` is set,
 * as the canvas does: the render runs inside the component Storybook makes of it. Returns how
 * often the story's render ran, the markup, and the snippet Show code was given.
 */
async function run(parameters: Record<string, unknown>, own: boolean) {
  const channel = mockChannel();
  addons.setChannel(channel);
  let snippet: string | undefined;
  channel.on(SNIPPET_RENDERED, (event: { source: string }) => {
    snippet = event.source;
  });
  let calls = 0;
  function Render(args: Record<string, unknown>) {
    calls += 1;
    // A hook, as a story's render holds: called outside a component it throws.
    useRef(null);
    return createElement("p", { title: args.title }, "Hi");
  }
  const hooks = new HooksContext<ReactRenderer>();
  const args = { title: "greeting" };
  const context = {
    id: "story",
    args,
    unmappedArgs: args,
    hooks,
    parameters: { jsx: jsxSourceOptions, ...parameters },
    originalStoryFn: Render,
  } as unknown as StoryContext<ReactRenderer>;
  const story = applyHooks(applyDecorators)(
    (ctx) => ctx.originalStoryFn(ctx.args, ctx),
    own ? [...decorators, withOneRender] : decorators,
  );
  const markup = renderToStaticMarkup(
    createElement(function Canvas() {
      return story(context) as ReactElement;
    }),
  );
  hooks.triggerEffects();
  await Promise.resolve();
  return { calls, markup, snippet };
}

const HAND_WRITTEN = {
  __isArgsStory: true,
  docs: { source: { code: "<Greeting />" } },
};

describe("withOneRender", () => {
  it("is needed: Storybook's JSX decorator runs a render twice even for a hand-written snippet", async () => {
    const { calls } = await run(HAND_WRITTEN, false);
    expect(calls).toBe(2);
  });

  it("runs the render of a story whose snippet is hand-written once", async () => {
    const { calls, markup } = await run(HAND_WRITTEN, true);
    expect(calls).toBe(1);
    expect(markup).toBe('<p title="greeting">Hi</p>');
  });

  it("runs the render of a story that takes no args once", async () => {
    const { calls, markup } = await run({ __isArgsStory: false }, true);
    expect(calls).toBe(1);
    expect(markup).toBe('<p title="greeting">Hi</p>');
  });

  it("leaves a render whose element Show code prints to be printed", async () => {
    const { calls, markup, snippet } = await run({ __isArgsStory: true }, true);
    expect(calls).toBe(2);
    expect(markup).toBe('<p title="greeting">Hi</p>');
    expect(snippet).toContain('<p title="greeting">');
  });
});

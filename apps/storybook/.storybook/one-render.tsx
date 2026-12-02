import type { Decorator, StoryContext } from "@storybook/react-vite";
import type { ReactNode } from "react";

type Render = StoryContext["originalStoryFn"];

const AS_COMPONENT = new WeakMap<Render, Render>();

/** `render`, run as a component of its own: one type per render, so a re-render keeps its state. */
function asComponent(render: Render): Render {
  let wrapped = AS_COMPONENT.get(render);
  if (wrapped === undefined) {
    function StoryRender({
      args,
      context,
    }: {
      args: StoryContext["args"];
      context: StoryContext;
    }): ReactNode {
      return render(args, context) as ReactNode;
    }
    wrapped = ((args, context) => (
      <StoryRender args={args} context={context as StoryContext} />
    )) as Render;
    AS_COMPONENT.set(render, wrapped);
  }
  return wrapped;
}

/**
 * Whether Show code is printed from the element the story's render returns: Storybook's own
 * test, in the JSX decorator of `@storybook/react`.
 */
function printsFromRender({ parameters }: StoryContext): boolean {
  if (parameters.__isPortableStory) return false;
  const source = parameters.docs?.source;
  if (source?.type === "dynamic") return true;
  return (
    parameters.__isArgsStory === true &&
    !source?.code &&
    source?.type !== "code"
  );
}

/**
 * Runs a story's render once per render of the story. Storybook's JSX decorator calls the render
 * a second time, inside its own component, to print the element it returns, and does so even
 * when the snippet is written by hand: every hook in the render ran twice, and a second
 * `useScrollInsets`, its refs never attached, wrote the page's `scroll-padding` back to its bare
 * gap. Where the snippet does not come from the element, the render is handed to the story as a
 * component, so that call gets an element and runs nothing. A render whose element is printed
 * still runs twice, as printing it needs it.
 */
export const withOneRender: Decorator = (Story, context) =>
  printsFromRender(context) ? (
    <Story />
  ) : (
    <Story originalStoryFn={asComponent(context.originalStoryFn)} />
  );

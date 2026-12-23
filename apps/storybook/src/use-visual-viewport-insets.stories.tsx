import { Banner } from "@orz/ui/components/banner";
import { Textarea } from "@orz/ui/components/textarea";
import { Window } from "@orz/ui/components/window";
import {
  useVisualViewportInsets,
  VIEWPORT_CHROME_EVENT,
  visualViewportInsets,
} from "@orz/ui/hooks/viewport-chrome";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";

const USAGE = `import { useVisualViewportInsets } from "@orz/ui/hooks/viewport-chrome";

function App() {
  // Once, at the root: writes --orz-vv-top and --orz-vv-bottom on the elements
  // marked data-vv-follow, which read them.
  useVisualViewportInsets();
  return (
    <>
      <header data-vv-follow="" className="sticky" style={{ top: "var(--orz-vv-top, 0px)" }}>
        …
      </header>
      <main>…</main>
      <div data-vv-follow="" className="sticky" style={{ bottom: "var(--orz-vv-bottom, 0px)" }}>
        <textarea />
      </div>
    </>
  );
}`;

const meta = {
  title: "ui/Hooks/useVisualViewportInsets",
  parameters: {
    guidelines: "/guidelines/platforms/touch-and-mobile/",
    layout: "fullscreen",
    // The edges stick to the window; drawn inline, they would stick in the
    // docs page and ride its scroll.
    docs: { story: { inline: false, iframeHeight: 480 } },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const PARAGRAPHS = Array.from({ length: 30 }, (_, i) => i + 1);

/**
 * Open this on a phone and focus the box: the keyboard shrinks only the visual
 * viewport, and the bar rides its bottom edge instead of sinking behind the
 * keyboard. Drag the page with the keyboard up, and the header stays on
 * screen. On a desktop both offsets stay at zero.
 */
export const Usage: Story = {
  parameters: { docs: { source: { code: USAGE, language: "tsx" } } },
  render: function Render() {
    useVisualViewportInsets();
    const [edges, setEdges] = useState(visualViewportInsets);
    useEffect(() => {
      const follow = () => setEdges(visualViewportInsets());
      window.addEventListener(VIEWPORT_CHROME_EVENT, follow);
      return () => window.removeEventListener(VIEWPORT_CHROME_EVENT, follow);
    }, []);
    return (
      <>
        <Banner
          asChild
          className="sticky z-10 p-2"
          style={{ top: "var(--orz-vv-top, 0px)" }}
        >
          <header data-vv-follow="">
            --orz-vv-top: <strong>{edges.top}px</strong> · --orz-vv-bottom:{" "}
            <strong>{edges.bottom}px</strong>
          </header>
        </Banner>
        <main className="grid gap-2 p-4">
          {PARAGRAPHS.map((n) => (
            <p key={n}>Paragraph {n}</p>
          ))}
        </main>
        <Window
          docked="bottom"
          data-vv-follow=""
          className="sticky p-2"
          style={{ bottom: "var(--orz-vv-bottom, 0px)" }}
        >
          <Textarea aria-label="Composer" placeholder="Focus me on a phone" />
        </Window>
      </>
    );
  },
};

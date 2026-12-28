import { INBOX_PEOPLE, INBOX_THREADS } from "@orz/fixtures/inbox.ts";
import { Banner } from "@orz/ui/components/banner";
import { Button } from "@orz/ui/components/button";
import { Pane } from "@orz/ui/components/pane";
import {
  StickyTitle,
  StickyTitleActions,
  StickyTitleSection,
  StickyTitleText,
  StickyTitleTop,
} from "@orz/ui/components/sticky-title";
import { useScrollInsets } from "@orz/ui/hooks/scroll-insets";
import { Markdown } from "@orz/ui-markdown";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowLeftIcon, ReplyIcon } from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";

const THREADS = INBOX_THREADS.slice(0, 8);

const USAGE = `const heading = useRef<HTMLHeadingElement>(null);

<Pane asChild className="bg-card [--orz-background:var(--orz-card)]">
  <article>
    <StickyTitle watch={heading} className="top-0" barClassName="px-6">
      <StickyTitleText>Inbox</StickyTitleText>
      {section && <StickyTitleSection>{section}</StickyTitleSection>}
      <StickyTitleActions>
        <StickyTitleTop />
      </StickyTitleActions>
    </StickyTitle>
    <h1 ref={heading}>Inbox</h1>
    …
  </article>
</Pane>`;

const WITH_ACTIONS = `<StickyTitle watch={heading} className="top-0" barClassName="px-6">
  <Button variant="ghost" size="icon-sm" asChild>
    <a href="#mail" aria-label="All mail">
      <ArrowLeftIcon />
    </a>
  </Button>
  <StickyTitleText>Inbox</StickyTitleText>
  {section && <StickyTitleSection>{section}</StickyTitleSection>}
  <StickyTitleActions>
    <Button variant="ghost" size="sm">
      <ReplyIcon />
      Reply
    </Button>
    <StickyTitleTop />
  </StickyTitleActions>
</StickyTitle>`;

const BELOW_A_HEADER = `const header = useRef<HTMLElement>(null);
const title = useRef<HTMLDivElement>(null);
const heading = useRef<HTMLHeadingElement>(null);
useScrollInsets({ top: [header, title] });

<Banner asChild className="sticky top-0 z-40 h-14 print:static">
  <header ref={header}>…</header>
</Banner>
<article>
  <StickyTitle ref={title} watch={heading} className="top-14" barClassName="px-6">
    <StickyTitleText>Inbox</StickyTitleText>
    <StickyTitleActions>
      <StickyTitleTop />
    </StickyTitleActions>
  </StickyTitle>
  <h1 ref={heading}>Inbox</h1>
  …
</article>`;

/** The subject of the last thread scrolled up under the bar, as an app's contents would mark it. */
function useReading(page: RefObject<HTMLElement | null>) {
  const [reading, setReading] = useState<string>();
  useEffect(() => {
    const onScroll = () => {
      let current: string | undefined;
      for (const heading of page.current?.querySelectorAll("h2") ?? []) {
        if (heading.getBoundingClientRect().top < 64) {
          current = heading.textContent ?? undefined;
        }
      }
      setReading(current);
    };
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, [page]);
  return reading;
}

const meta = {
  title: "ui/Primitives/StickyTitle",
  component: StickyTitle,
  parameters: {
    guidelines: "/guidelines/patterns/navigation/",
    layout: "fullscreen",
    // The bar sticks to the window as it scrolls: drawn inline, it would ride the docs page.
    docs: {
      story: { inline: false, iframeHeight: 480 },
      source: { code: USAGE, language: "tsx" },
    },
  },
  args: {
    // The page's own heading, which each story's render hands in.
    watch: { current: null },
    className: "top-0",
    barClassName: "px-6",
  },
  argTypes: { watch: { control: false } },
} satisfies Meta<typeof StickyTitle>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Scroll the page: once the title has gone under the window's top, the bar holds it there with
 * the thread being read, and takes the reader back to the top.
 */
export const Playground: Story = {
  render: function Render(args) {
    const heading = useRef<HTMLHeadingElement>(null);
    const page = useRef<HTMLElement>(null);
    const section = useReading(page);
    return (
      <Pane
        asChild
        className="min-h-dvh bg-card text-card-foreground [--orz-background:var(--orz-card)]"
      >
        <article ref={page}>
          <StickyTitle {...args} watch={heading}>
            <StickyTitleText>Inbox</StickyTitleText>
            {section && <StickyTitleSection>{section}</StickyTitleSection>}
            <StickyTitleActions>
              <StickyTitleTop />
            </StickyTitleActions>
          </StickyTitle>
          <div className="px-6 py-8">
            <h1
              ref={heading}
              className="font-semibold text-heading-1 tracking-tight"
            >
              Inbox
            </h1>
            {THREADS.map((thread) => (
              <section key={thread.id}>
                <h2 className="mt-8 font-semibold text-heading-3">
                  {thread.subject}
                </h2>
                {thread.messages.map((message) => (
                  <div key={message.at} className="mt-3">
                    <p className="text-muted-foreground text-ui-sm">
                      {INBOX_PEOPLE[message.from] ?? message.from}
                    </p>
                    <Markdown className="mt-1">{message.body}</Markdown>
                  </div>
                ))}
              </section>
            ))}
          </div>
        </article>
      </Pane>
    );
  },
};

/**
 * A way back before the title and a command after it, each the caller's own: what the page's
 * header offers, kept in reach as the page scrolls.
 */
export const WithActions: Story = {
  parameters: { docs: { source: { code: WITH_ACTIONS, language: "tsx" } } },
  render: function Render(args) {
    const heading = useRef<HTMLHeadingElement>(null);
    const page = useRef<HTMLElement>(null);
    const section = useReading(page);
    return (
      <Pane
        asChild
        className="min-h-dvh bg-card text-card-foreground [--orz-background:var(--orz-card)]"
      >
        <article ref={page}>
          <StickyTitle {...args} watch={heading}>
            <Button variant="ghost" size="icon-sm" asChild>
              <a href="#mail" aria-label="All mail">
                <ArrowLeftIcon />
              </a>
            </Button>
            <StickyTitleText>Inbox</StickyTitleText>
            {section && <StickyTitleSection>{section}</StickyTitleSection>}
            <StickyTitleActions>
              <Button variant="ghost" size="sm">
                <ReplyIcon />
                Reply
              </Button>
              <StickyTitleTop />
            </StickyTitleActions>
          </StickyTitle>
          <div className="px-6 py-8">
            <h1
              ref={heading}
              className="font-semibold text-heading-1 tracking-tight"
            >
              Inbox
            </h1>
            {THREADS.map((thread) => (
              <section key={thread.id}>
                <h2 className="mt-8 font-semibold text-heading-3">
                  {thread.subject}
                </h2>
                {thread.messages.map((message) => (
                  <div key={message.at} className="mt-3">
                    <p className="text-muted-foreground text-ui-sm">
                      {INBOX_PEOPLE[message.from] ?? message.from}
                    </p>
                    <Markdown className="mt-1">{message.body}</Markdown>
                  </div>
                ))}
              </section>
            ))}
          </div>
        </article>
      </Pane>
    );
  },
};

/**
 * Under a header that is pinned too, both handed to `useScrollInsets`: a link in the header goes to
 * its thread, and the thread's subject lands below the bar and the stretch where the text fades
 * out, also from the top of the page, where the bar does not show before the jump.
 */
export const BelowAHeader: Story = {
  args: { className: "top-14" },
  parameters: { docs: { source: { code: BELOW_A_HEADER, language: "tsx" } } },
  render: function Render(args) {
    const header = useRef<HTMLElement>(null);
    const title = useRef<HTMLDivElement>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    useScrollInsets({ top: [header, title] });
    return (
      <>
        <Banner
          asChild
          className="sticky top-0 z-40 print:static flex h-14 items-center gap-2 px-6"
        >
          <header ref={header}>
            {[1, 4, 7].map((n) => (
              <Button key={n} variant="outline" size="sm" asChild>
                <a href={`#thread-${n}`}>Thread {n}</a>
              </Button>
            ))}
          </header>
        </Banner>
        <article className="bg-background">
          <StickyTitle {...args} ref={title} watch={heading}>
            <StickyTitleText>Inbox</StickyTitleText>
            <StickyTitleActions>
              <StickyTitleTop />
            </StickyTitleActions>
          </StickyTitle>
          <div className="px-6 pt-8 pb-[100vh]">
            <h1
              ref={heading}
              className="font-semibold text-heading-1 tracking-tight"
            >
              Inbox
            </h1>
            {THREADS.map((thread, i) => (
              <section key={thread.id} className="mt-8">
                <h2
                  id={`thread-${i + 1}`}
                  className="font-semibold text-heading-3"
                >
                  {thread.subject}
                </h2>
                {thread.messages.map((message) => (
                  <Markdown key={message.at} className="mt-3">
                    {message.body}
                  </Markdown>
                ))}
              </section>
            ))}
          </div>
        </article>
      </>
    );
  },
};

/**
 * A bar in each state, for the computed-style probe: one shown, its heading fixed wholly above
 * the window, with a section and the way back to the top; one hidden, its heading in sight
 * below it. Each box is of no height and its bar hangs below it, so the gap keeps the two apart.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: function Render(args) {
    const above = useRef<HTMLHeadingElement>(null);
    const below = useRef<HTMLHeadingElement>(null);
    return (
      <div className="grid gap-16">
        <StickyTitle {...args} watch={above}>
          <StickyTitleText>Shown title</StickyTitleText>
          <StickyTitleSection>Shown section</StickyTitleSection>
          <StickyTitleActions>
            <StickyTitleTop label="Back to the top (shown)" />
          </StickyTitleActions>
        </StickyTitle>
        <h2 ref={above} className="fixed -top-40">
          Shown heading
        </h2>
        <StickyTitle {...args} watch={below}>
          <StickyTitleText>Hidden title</StickyTitleText>
          <StickyTitleSection>Hidden section</StickyTitleSection>
          <StickyTitleActions>
            <StickyTitleTop label="Back to the top (hidden)" />
          </StickyTitleActions>
        </StickyTitle>
        <h2 ref={below} className="px-6">
          Hidden heading
        </h2>
      </div>
    );
  },
};

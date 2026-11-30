import { Button } from "@orz/ui/components/button";
import {
  DelayedSkeletonProvider as DelayedSkeletonProviderView,
  DelayedSkeleton as DelayedSkeletonView,
  Skeleton,
} from "@orz/ui/components/skeleton";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import { withWidth } from "./decorators.tsx";

const HANDOVER = `import { DelayedSkeleton, DelayedSkeletonProvider, Skeleton } from "@orz/ui/components/skeleton";

// The route draws a skeleton while the page's code loads; the page, once mounted, draws its
// own while its data loads. One provider around both makes them one wait.
<DelayedSkeletonProvider>
  <Suspense
    fallback={
      <DelayedSkeleton className="grid gap-2">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
      </DelayedSkeleton>
    }
  >
    <Outlet />
  </Suspense>
</DelayedSkeletonProvider>

function Page() {
  const notes = useNotes();
  if (notes.loading) {
    return (
      <DelayedSkeleton className="grid gap-2">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
      </DelayedSkeleton>
    );
  }
  return <NoteList notes={notes.data} />;
}`;

const meta = {
  title: "ui/Primitives/Skeleton",
  component: Skeleton,
  parameters: { guidelines: "/guidelines/patterns/loading-empty-and-error/" },
} satisfies Meta<typeof Skeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  args: { className: "h-4 w-48" },
};

export const Row: Story = {
  decorators: [withWidth("max-w-sm")],
  render: (args) => (
    <div className="flex items-center gap-3">
      <Skeleton {...args} className="size-8 rounded-full" />
      <div className="grid flex-1 gap-2">
        <Skeleton {...args} className="h-4 w-3/4" />
        <Skeleton {...args} className="h-4 w-1/2" />
      </div>
    </div>
  ),
};

/**
 * Nothing for the first half second, then the skeletons inside fade in: a load that settles
 * sooner never shows them. The box holds their place from the start. Remount the story to see the
 * wait again.
 */
export const DelayedSkeleton: Story = {
  decorators: [withWidth("max-w-sm")],
  render: (args) => (
    <DelayedSkeletonView className="flex items-center gap-3">
      <Skeleton {...args} className="size-8 rounded-full" />
      <div className="grid flex-1 gap-2">
        <Skeleton {...args} className="h-4 w-3/4" />
        <Skeleton {...args} className="h-4 w-1/2" />
      </div>
    </DelayedSkeletonView>
  ),
};

/**
 * Press **Reload**. The route's skeleton fades in after half a second; at one second the page's
 * own takes over, carrying on the same wait, so the lines stay put rather than blinking out and
 * waiting again; at two and a half seconds the content arrives.
 */
export const DelayedSkeletonProvider: Story = {
  decorators: [withWidth("max-w-sm")],
  parameters: { docs: { source: { code: HANDOVER, language: "tsx" } } },
  render: function Render(args) {
    const [step, setStep] = useState<"route" | "page" | "done">("route");
    const [run, setRun] = useState(0);
    // biome-ignore lint/correctness/useExhaustiveDependencies: each Reload starts the load over.
    useEffect(() => {
      setStep("route");
      const page = setTimeout(() => setStep("page"), 1000);
      const done = setTimeout(() => setStep("done"), 2500);
      return () => {
        clearTimeout(page);
        clearTimeout(done);
      };
    }, [run]);
    return (
      <div className="grid gap-3">
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => setRun((n) => n + 1)}
        >
          Reload
        </Button>
        <DelayedSkeletonProviderView>
          {step === "done" ? (
            <p className="text-ui">
              The fetch task gives up on the first network error.
            </p>
          ) : (
            <DelayedSkeletonView
              key={step}
              data-step={step}
              className="grid gap-2"
            >
              <Skeleton {...args} className="h-4 w-3/4" />
              <Skeleton {...args} className="h-4 w-1/2" />
            </DelayedSkeletonView>
          )}
        </DelayedSkeletonProviderView>
      </div>
    );
  },
};

import { BROKEN_PICTURE, file } from "@orz/fixtures/files.ts";
import { ImagePlace } from "@orz/ui-content/attachment";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { withWidth } from "./decorators.tsx";

const PICTURE = file("settings-after.svg");
const SMALL = file("gradient.png");

const SNIPPET = `import { ImagePlace } from "@orz/ui-content/attachment";

// The <img> takes what its place gives it: a width, a height and loading="lazy" until it is there.
<ImagePlace src={src} dimensions={{ width: 720, height: 460 }} alt={alt}>
  {(image) => <img {...image} src={src} alt={alt} />}
</ImagePlace>`;

/**
 * The room a picture will take in a document, held until it arrives, so that nothing below it
 * moves. `imageContent`, `markdownEmbeds` and `imagePairs` hold it for a file whose source has
 * `dimensions`; a renderer of an app's own draws its `<img>` in one. The picture loads once the
 * reader scrolls near, and is drawn at its own size once it is there, whatever `dimensions` said.
 */
const meta = {
  title: "ui-content/ImagePlace",
  component: ImagePlace,
  parameters: {
    guidelines: "/guidelines/patterns/loading-empty-and-error/",
    docs: { source: { code: SNIPPET, language: "tsx" } },
  },
  args: {
    src: PICTURE.url,
    dimensions: PICTURE.dimensions,
    alt: "Settings",
    children: () => null,
  },
  argTypes: { children: { control: false } },
  decorators: [withWidth("max-w-xl")],
  render: (args) => (
    <ImagePlace {...args}>
      {(image) => <img {...image} src={args.src} alt={args.alt} />}
    </ImagePlace>
  ),
} satisfies Meta<typeof ImagePlace>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/**
 * With no `src` yet, as while the app looks the file up, the place is held and nothing loads. The
 * skeleton fades in after half a second, as it does over a picture on its way.
 */
export const Waiting: Story = { args: { src: undefined } };

/** A picture that does not load leaves its place, framed, around the browser's broken picture. */
export const Failed: Story = {
  args: { src: BROKEN_PICTURE.url, dimensions: BROKEN_PICTURE.dimensions },
};

/** Without `dimensions` no place is held: the picture takes its room when it arrives. */
export const UnknownSize: Story = { args: { dimensions: undefined } };

/**
 * A place waiting for its picture, one it arrived in, one it failed in, and a picture that holds no
 * place, in a column wider than the picture and in one narrower, for the computed-style probe.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-4">
      {["w-96", "w-40"].map((width) => (
        <div key={width} className={`grid gap-4 ${width}`}>
          <ImagePlace
            {...args}
            src={undefined}
            dimensions={SMALL.dimensions}
            alt={`Waiting (${width})`}
          />
          {[
            { state: "Loaded", src: SMALL.url },
            { state: "Failed", src: BROKEN_PICTURE.url },
          ].map(({ state, src }) => (
            <ImagePlace
              {...args}
              key={state}
              src={src}
              dimensions={SMALL.dimensions}
            >
              {(image) => (
                <img {...image} src={src} alt={`${state} (${width})`} />
              )}
            </ImagePlace>
          ))}
          <ImagePlace {...args} src={SMALL.url} dimensions={undefined}>
            {(image) => (
              <img {...image} src={SMALL.url} alt={`No place (${width})`} />
            )}
          </ImagePlace>
        </div>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() => {
      for (const state of ["waiting", "loaded", "failed"])
        expect(
          canvasElement.querySelectorAll(`[data-state="${state}"]`),
        ).toHaveLength(2);
    });
  },
};

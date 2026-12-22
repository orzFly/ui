import { BROKEN_PICTURE, file } from "@orz/fixtures/files.ts";
import { ImagePlace } from "@orz/ui-content/attachment";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { withWidth } from "./decorators.tsx";

const PICTURE = file("settings-after.svg");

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

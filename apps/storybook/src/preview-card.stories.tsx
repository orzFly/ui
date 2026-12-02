import coverUrl from "@orz/fixtures/attachment/gradient.png?url&no-inline";
import settingsAfterUrl from "@orz/fixtures/attachment/settings-after.svg?url&no-inline";
import settingsBeforeUrl from "@orz/fixtures/attachment/settings-before.svg?url&no-inline";
import {
  PreviewCard,
  PreviewCardDescription,
  PreviewCardLabel,
  PreviewCardLink,
  PreviewCardPicture,
  PreviewCardTitle,
} from "@orz/ui/components/preview-card";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { withWidth } from "./decorators.tsx";

const meta = {
  title: "ui/Primitives/PreviewCard",
  component: PreviewCard,
  parameters: { guidelines: "/guidelines/foundations/surfaces/" },
  args: {
    children: (
      <>
        <PreviewCardPicture>
          <img src={settingsAfterUrl} alt="" width={720} height={460} />
        </PreviewCardPicture>
        <PreviewCardTitle>
          <PreviewCardLink href="#settings">Settings</PreviewCardLink>
        </PreviewCardTitle>
        <PreviewCardLabel>Proposed</PreviewCardLabel>
        <PreviewCardDescription>
          The account's settings, a section to a page
        </PreviewCardDescription>
      </>
    ),
  },
  decorators: [withWidth("max-w-sm")],
} satisfies Meta<typeof PreviewCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/**
 * A wall of places, each a picture at its own proportions: a card's height follows its picture,
 * and the link covers the whole card.
 */
export const Wall: Story = {
  decorators: [withWidth("max-w-4xl")],
  render: (args) => (
    <ul className="grid grid-cols-3 gap-x-module gap-y-5">
      {[
        {
          name: "Settings",
          label: "Current",
          line: "The account's settings in one long form",
          src: settingsBeforeUrl,
          size: [720, 460],
        },
        {
          name: "Settings",
          label: "Proposed",
          line: "The account's settings, a section to a page",
          src: settingsAfterUrl,
          size: [720, 460],
        },
        {
          name: "Cover",
          label: "Draft",
          line: "The release notes' cover art",
          src: coverUrl,
          size: [320, 200],
        },
      ].map(({ name, label, line, src, size: [width, height] }) => (
        <li key={src}>
          <PreviewCard {...args}>
            <PreviewCardPicture>
              <img src={src} alt="" width={width} height={height} />
            </PreviewCardPicture>
            <PreviewCardTitle asChild>
              <h2>
                <PreviewCardLink href={`#${label.toLowerCase()}`}>
                  {name}
                </PreviewCardLink>
              </h2>
            </PreviewCardTitle>
            <PreviewCardLabel>{label}</PreviewCardLabel>
            <PreviewCardDescription>{line}</PreviewCardDescription>
          </PreviewCard>
        </li>
      ))}
    </ul>
  ),
};

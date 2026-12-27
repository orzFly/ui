import {
  ENCODED_EML,
  ENCODED_EML_BYTES,
  FLOWED_EML,
  HTML_ONLY_EML,
  SERIES_EML,
} from "@orz/fixtures/mail.ts";
import { ATTACHMENT_RENDERERS } from "@orz/fixtures/renderers.ts";
import { MailMessage } from "@orz/ui-mail";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { withRenderers, withWidth } from "./decorators.tsx";

const ENCODED_SNIPPET = `import { MailMessage } from "@orz/ui-mail";

// Bytes, so the iso-8859-1 body decodes in its own charset.
const raw = new Uint8Array(await response.arrayBuffer());

<MailMessage raw={raw} />`;

const VIEW_HREF_SNIPPET = `import { MailMessage } from "@orz/ui-mail";

// The app's own page, which reads the part from its rawUrl; the viewer and Download keep to the part.
<MailMessage
  raw={raw}
  viewHref={(part) => \`https://app.example/part#\${part.rawUrl}\`}
/>`;

/**
 * A mail message from its raw text or bytes: the header, the body as plain text or HTML, and the
 * attachments, which open in a viewer of their own over the message and are drawn by the app's
 * renderers, so a patch is a diff.
 */
const meta = {
  title: "ui-mail/MailMessage",
  component: MailMessage,
  args: { raw: SERIES_EML },
  argTypes: { viewHref: { control: false } },
  parameters: { guidelines: "/guidelines/patterns/long-content/" },
  decorators: [withWidth("max-w-3xl"), withRenderers(...ATTACHMENT_RENDERERS)],
} satisfies Meta<typeof MailMessage>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A patch series' cover letter, with a plain and an HTML body, two patches, a screenshot and a HAR. */
export const Playground: Story = {};

/** HTML only: no switch, an inline image by Content-ID, and a remote pixel that is not loaded. */
export const HtmlOnly: Story = {
  args: { raw: HTML_ONLY_EML },
};

/** A `format=flowed` body wraps at the reader's width; quoted lines are muted. */
export const Flowed: Story = {
  args: { raw: FLOWED_EML },
};

/**
 * Each attachment's link goes to a page of the app's, as the viewer's Open in new tab does: point at
 * a name for its address. A plain click still opens the viewer on the attachment itself.
 */
export const ViewHref: Story = {
  args: {
    viewHref: (part) => `https://app.example/part#${part.rawUrl}`,
  },
  parameters: {
    docs: { source: { code: VIEW_HREF_SNIPPET, language: "tsx" } },
  },
};

/** Encoded words in the header, and an 8bit iso-8859-1 body read from its bytes. */
export const Encoded: Story = {
  args: { raw: ENCODED_EML_BYTES },
  parameters: {
    docs: { source: { code: ENCODED_SNIPPET, language: "tsx" } },
  },
};

/** The same message as a string: the 8bit body was decoded once already, and garbles. */
export const EncodedAsString: Story = {
  tags: ["edge", "!autodocs"],
  args: { raw: ENCODED_EML },
};

/** Text that is not a message. */
export const Malformed: Story = {
  tags: ["edge", "!autodocs"],
  args: { raw: "This is a note someone saved with the wrong extension.\n" },
};

/** An HTML body as tall as its window (`body{min-height:100vh}`), whose frame settles at one height. */
export const HtmlSizedToWindow: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    raw: [
      "From: alice <noreply@example.com>",
      "Subject: Sized to its window",
      "Content-Type: text/html; charset=utf-8",
      "",
      "<!doctype html><html><head><style>body{min-height:100vh}</style></head>",
      "<body><p>A message that asks to fill its window.</p></body></html>",
      "",
    ].join("\r\n"),
  },
};

/** Headers and nothing else. */
export const NoBody: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    raw: "From: alice <noreply@example.com>\r\nSubject: Empty\r\n\r\n",
  },
};

const message = (...lines: string[]) => lines.join("\r\n");

const MATRIX = {
  // Every header Details lists, and both bodies.
  both: message(
    "From: alice <noreply@example.com>",
    "To: dev@lists.example.com",
    "Cc: bot-one <bot-one@example.com>",
    "Reply-To: newcomer <newcomer@example.com>",
    "Subject: Both bodies",
    "Date: Tue, 20 Oct 2026 16:04:27 +0000",
    "Message-ID: <both-1@example.com>",
    "In-Reply-To: <before-1@example.com>",
    "References: <first-1@example.com> <before-1@example.com>",
    'Content-Type: multipart/alternative; boundary="alt"',
    "",
    "--alt",
    "Content-Type: text/plain; charset=utf-8",
    "",
    "Plain, as sent: https://app.example/builds/317 is a link.",
    "> A quoted line.",
    "--alt",
    "Content-Type: text/html; charset=utf-8",
    "",
    "<p>The HTML body.</p>",
    "--alt--",
    "",
  ),
  html: message(
    "From: bot-one <bot-one@example.com>",
    "To: alice <noreply@example.com>",
    "Subject: HTML alone",
    "Date: Tue, 20 Oct 2026 16:20:11 +0000",
    "Content-Type: text/html; charset=utf-8",
    "",
    '<p>An image from elsewhere: <img src="https://example.com/pixel.gif" alt=""></p>',
    "",
  ),
  flowed: message(
    "From: newcomer <newcomer@example.com>",
    "To: alice <noreply@example.com>",
    "Subject: Flowed",
    "Date: Wed, 21 Oct 2026 08:12:05 +0200",
    "Content-Type: text/plain; charset=utf-8; format=flowed",
    "",
    "> A quoted line.",
    "A line of enough words to wrap in the column this is shown in, to https://app.example/tasks/42.",
    "",
  ),
  bare: message(
    "From: noreply@example.com",
    "Date: some day last week",
    "",
    "",
  ),
  malformed: "A note saved with the wrong extension.\n",
};

/**
 * Each part a message draws, once: every header under Details, a plain body as sent and a flowed
 * one, an HTML body with an image left out, a message without a subject, a name or a body, and
 * text that is no message.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  render: (args) => (
    <div className="grid items-start gap-6 sm:grid-cols-2">
      {Object.entries(MATRIX).map(([name, raw]) => (
        <MailMessage {...args} key={name} raw={raw} />
      ))}
    </div>
  ),
  play: async ({ canvas, userEvent }) => {
    await canvas.findByRole("heading", { name: "Both bodies" });
    const [details] = canvas.getAllByRole("button", { name: "Details" });
    await userEvent.click(details as HTMLElement);
    await canvas.findByText("<both-1@example.com>");
  },
};

/** In a grid whose column is `auto`, narrower than a line of the body: the line scrolls in its block. */
export const InAnAutoColumn: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [
    (Story) => (
      <div className="grid w-80">
        <div>
          <Story />
        </div>
      </div>
    ),
  ],
  play: async ({ canvas }) => {
    const message = await canvas.findByRole("article");
    const text = canvas.getByRole("region", { name: "Message text" });
    expect(message.getBoundingClientRect().width).toBe(320);
    expect(text.scrollWidth).toBeGreaterThan(text.clientWidth);
  },
};

/** The matrix below the `sm` breakpoint, where a date takes a line of its own. */
export const MatrixOnAPhone: Story = {
  ...Matrix,
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: false },
  },
};

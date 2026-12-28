import logo from "@orz/fixtures/attachment/logo.svg?raw";
import {
  ARABIC_EML,
  ENCODED_EML,
  ENCODED_EML_BYTES,
  FLOWED_EML,
  HTML_ONLY_EML,
  SERIES_EML,
} from "@orz/fixtures/mail.ts";
import { ATTACHMENT_RENDERERS } from "@orz/fixtures/renderers.ts";
import { Button } from "@orz/ui/components/button";
import { Content } from "@orz/ui-content";
import type { FileSource } from "@orz/ui-content/attachment";
import { MailMessage, useMailPartFile } from "@orz/ui-mail";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import { expect } from "storybook/test";
import { withPaneHeight, withRenderers, withWidth } from "./decorators.tsx";

const ENCODED_SNIPPET = `import { MailMessage } from "@orz/ui-mail";

// Bytes, so the iso-8859-1 body decodes in its own charset.
const raw = new Uint8Array(await response.arrayBuffer());

<MailMessage raw={raw} />`;

const VIEW_HREF_SNIPPET = `import { MailMessage } from "@orz/ui-mail";

// The app's own page, which reads the part from its rawUrl; the viewer and Download keep to the part.
<MailMessage
  raw={raw}
  viewHref={(part) => {
    const file = new URLSearchParams({ name: part.name, type: part.mime ?? "" });
    return \`/part?\${file}#\${part.rawUrl}\`;
  }}
/>`;

const PART_FILE_SNIPPET = `import { Content } from "@orz/ui-content";
import { useMailPartFile } from "@orz/ui-mail";

// The name and the type as the sender wrote them, and the bytes the page read.
function PartPage({ name, mime, content }) {
  const file = useMailPartFile({ name, mime, content });
  if (file === null) return null;
  return (
    <>
      <Button asChild>
        <a href={file.downloadUrl} download={file.name}>Download</a>
      </Button>
      <Content source={file} placement="viewer" />
    </>
  );
}`;

/** The story below as the app's page for a part. */
const partPage = ({ name, mime = "", rawUrl }: FileSource) =>
  `iframe.html?${new URLSearchParams({
    id: "ui-mail-mailmessage--use-mail-part-file",
    viewMode: "story",
    name,
    type: mime,
  })}#${rawUrl}`;

const LOGO = {
  name: "logo.svg",
  mime: "image/svg+xml",
  content: new TextEncoder().encode(logo).buffer as ArrayBuffer,
};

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
 * Each attachment's link goes to a page of the app's, as the viewer's Open in new tab does: here to
 * the story below, on the attachment. A plain click still opens the viewer on the attachment itself.
 */
export const ViewHref: Story = {
  args: { viewHref: partPage },
  parameters: {
    docs: { source: { code: VIEW_HREF_SNIPPET, language: "tsx" } },
  },
};

/**
 * A part as a file, for a page of the app's own that shows one: what draws it and what saves it,
 * whatever type its sender gave it.
 */
export const UseMailPartFile: Story = {
  name: "useMailPartFile",
  render: function Render() {
    // The part a link of `ViewHref`'s opened this on, or a picture.
    const [rawUrl] = useState(() => /^#(blob:.+)/.exec(location.hash)?.[1]);
    const [part, setPart] = useState(rawUrl === undefined ? LOGO : null);
    const file = useMailPartFile(part);
    useEffect(() => {
      if (rawUrl === undefined) return;
      const query = new URLSearchParams(location.search);
      const name = query.get("name") ?? "";
      const mime = query.get("type") ?? "";
      fetch(rawUrl)
        .then((response) => response.arrayBuffer())
        .then((content) => setPart({ name, mime, content }));
    }, [rawUrl]);
    return (
      <div className="flex flex-col items-start gap-3">
        {file && (
          <>
            <Button asChild variant="outline" size="sm">
              <a href={file.downloadUrl} download={file.name}>
                Download
              </a>
            </Button>
            <div className="w-full">
              <Content source={file} placement="viewer" />
            </div>
          </>
        )}
      </div>
    );
  },
  decorators: [withPaneHeight("24rem")],
  parameters: {
    docs: { source: { code: PART_FILE_SNIPPET, language: "tsx" } },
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

/**
 * A message in Arabic and one in English, on a page read from the left and in a part read from the
 * right: each line of a body from its own side, each name with its marks.
 */
export const EitherWay: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-8">
      {["ltr", "rtl"].map((dir) => (
        <div key={dir} dir={dir} className="grid gap-8">
          <MailMessage {...args} raw={ARABIC_EML} />
          <MailMessage {...args} raw={SERIES_EML} />
        </div>
      ))}
    </div>
  ),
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

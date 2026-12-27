import logo from "@orz/fixtures/attachment/logo.svg?raw";
import { Avatar, AvatarFallback, AvatarImage } from "@orz/ui/components/avatar";
import { FileDrop, FileDropTrigger } from "@orz/ui/components/file-drop";
import { usePictureUrl } from "@orz/ui/hooks/use-picture-url";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { UploadIcon } from "lucide-react";
import { useState } from "react";
import { withWidth } from "./decorators.tsx";

const USAGE = `import { usePictureUrl } from "@orz/ui/hooks/use-picture-url";
import { useState } from "react";

function Picture() {
  const [file, setFile] = useState<File>();
  const src = usePictureUrl(file);
  return (
    <FileDrop accept="image/*" onFile={setFile}>
      <Avatar size="lg">
        <AvatarImage src={src} alt="Your avatar" />
        <AvatarFallback>AL</AvatarFallback>
      </Avatar>
      <FileDropTrigger>Upload…</FileDropTrigger>
    </FileDrop>
  );
}`;

const meta = {
  title: "ui/Hooks/usePictureUrl",
  parameters: { guidelines: "/guidelines/patterns/forms/" },
  decorators: [withWidth("max-w-sm")],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/** The address to draw a chosen file from: a picture and nothing else, an SVG among them. */
export const Usage: Story = {
  parameters: { docs: { source: { code: USAGE, language: "tsx" } } },
  render: function Render() {
    const [file, setFile] = useState(
      () => new File([logo], "logo.svg", { type: "image/svg+xml" }),
    );
    const src = usePictureUrl(file);
    return (
      <FileDrop
        aria-label="Avatar"
        accept="image/*"
        onFile={setFile}
        className="flex items-center gap-3"
      >
        <Avatar size="lg">
          <AvatarImage src={src} alt="Your avatar" />
          <AvatarFallback>AL</AvatarFallback>
        </Avatar>
        <FileDropTrigger>
          <UploadIcon />
          Upload…
        </FileDropTrigger>
      </FileDrop>
    );
  },
};

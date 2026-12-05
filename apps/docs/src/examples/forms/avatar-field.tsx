import { Avatar, AvatarFallback, AvatarImage } from "@orz/ui/components/avatar";
import { Button } from "@orz/ui/components/button";
import { Field } from "@orz/ui/components/field";
import { FileDrop, FileDropTrigger } from "@orz/ui/components/file-drop";
import { Trash2Icon, UploadIcon } from "lucide-react";
import { useEffect, useState } from "react";

export function AvatarField() {
  // A preview of the chosen file, read where it lies; nothing is uploaded.
  const [src, setSrc] = useState<string>();
  const [error, setError] = useState<string>();
  // The address holds the file in memory until it is let go.
  useEffect(
    () => () => {
      if (src) URL.revokeObjectURL(src);
    },
    [src],
  );
  return (
    <Field
      label="Avatar"
      info="Choose an image, drop one on this row, or paste one."
      infoLabel="About the avatar"
      error={error}
      className="max-w-md"
    >
      <FileDrop
        accept="image/png,image/jpeg,image/webp"
        onFile={(file) => {
          setError(undefined);
          setSrc(URL.createObjectURL(file));
        }}
        onReject={() => setError("Choose a PNG, JPEG or WebP image.")}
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
        <Button
          variant="outline"
          disabled={!src}
          onClick={() => setSrc(undefined)}
        >
          <Trash2Icon />
          Remove
        </Button>
      </FileDrop>
    </Field>
  );
}

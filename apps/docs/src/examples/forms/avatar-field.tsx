import { Avatar, AvatarFallback, AvatarImage } from "@orz/ui/components/avatar";
import { Button } from "@orz/ui/components/button";
import { Field } from "@orz/ui/components/field";
import { FileDrop, FileDropTrigger } from "@orz/ui/components/file-drop";
import { usePictureUrl } from "@orz/ui/hooks/use-picture-url";
import { Trash2Icon, UploadIcon } from "lucide-react";
import { useState } from "react";

export function AvatarField() {
  const [file, setFile] = useState<File>();
  const [error, setError] = useState<string>();
  // A preview of the chosen file, read where it lies; nothing is uploaded.
  const src = usePictureUrl(file);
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
          setFile(file);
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
          disabled={!file}
          onClick={() => setFile(undefined)}
        >
          <Trash2Icon />
          Remove
        </Button>
      </FileDrop>
    </Field>
  );
}

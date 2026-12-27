import { useEffect, useState } from "react";
import { pictureUrl } from "../lib/picture.ts";

/**
 * `pictureUrl` for as long as the component shows the file: undefined until the address is there, and
 * while there is no file, and revoked when the file changes or the component unmounts.
 */
export function usePictureUrl(
  file: Blob | null | undefined,
): string | undefined {
  const [made, setMade] = useState<{ file: Blob; url: string }>();
  useEffect(() => {
    if (!file) return;
    let shown = true;
    const { url, revoke } = pictureUrl(file);
    if (typeof url === "string") setMade({ file, url });
    else {
      url.then((read) => {
        if (shown) setMade({ file, url: read });
      });
    }
    return () => {
      shown = false;
      revoke();
      // Or the same file, shown again, would first be given this one.
      setMade(undefined);
    };
  }, [file]);
  // The address made for an earlier file is already revoked.
  return made !== undefined && made.file === file ? made.url : undefined;
}

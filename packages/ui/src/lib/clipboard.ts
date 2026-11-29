import { toast } from "sonner";

/**
 * Copy through the browser's copy command: a page that is not a secure context, as one served
 * over plain http from another machine is, has no `navigator.clipboard`, but the command still
 * copies there. Browsers run it only during a press, which they stretch for a while after it:
 * about a second in WebKit, about five in Chromium and Firefox.
 */
function copyThroughCommand(text: string): boolean {
  if (typeof document === "undefined") return false;
  if (typeof document.execCommand !== "function") return false;
  let copied = false;
  const fill = (event: ClipboardEvent) => {
    // Ahead of the page's own copy handlers, which would copy their selection in its place.
    event.stopImmediatePropagation();
    if (!event.clipboardData) return;
    event.preventDefault();
    event.clipboardData.setData("text/plain", text);
    copied = true;
  };
  window.addEventListener("copy", fill, true);
  try {
    // Its answer is no proof: WebKit answers false with nothing selected, though the copy is made.
    document.execCommand("copy");
  } catch {
    // Some browsers throw rather than refuse.
  } finally {
    window.removeEventListener("copy", fill, true);
  }
  return copied;
}

/**
 * Copy without a word either way: for a component that reports the copy itself, as a view with
 * an `onCopy` does. Resolves to whether the copy worked.
 */
export async function writeClipboardQuietly(text: string): Promise<boolean> {
  const clipboard =
    typeof navigator === "undefined" ? undefined : navigator.clipboard;
  // Before any await, while the press that asked for the copy still counts.
  if (!clipboard?.writeText) return copyThroughCommand(text);
  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    // Refused, as a document without the focus is.
    return copyThroughCommand(text);
  }
}

/**
 * Copy, saying so only on failure: for a control that shows its own success where the reader is
 * already looking, as a Copy button that turns into a check does. Every failure here is the same
 * one, no clipboard to write to. Resolves to whether the copy worked.
 */
export async function writeClipboard(text: string): Promise<boolean> {
  if (await writeClipboardQuietly(text)) return true;
  toast.error("Clipboard is unavailable in this browser");
  return false;
}

/**
 * Copy and say so. The success message names what was copied — the caller
 * knows that; the failure one does not, because every failure here is the
 * same one: no clipboard to write to. Resolves to whether the copy worked,
 * so a caller can offer a fallback such as selecting the text.
 */
export async function copyToClipboard(
  text: string,
  ok: string,
): Promise<boolean> {
  if (!(await writeClipboard(text))) return false;
  toast.success(ok);
  return true;
}

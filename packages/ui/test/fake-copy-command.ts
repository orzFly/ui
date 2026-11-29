import { vi } from "vitest";

/**
 * The browser's copy command, `document.execCommand("copy")`, which happy-dom lacks, as a press
 * runs it: a copy event at the focused element, whose data reaches the clipboard once a handler
 * takes the event over. It answers false, as WebKit does with nothing selected though the copy is
 * made. Once the press is over it does nothing. `remove()` takes it away again.
 */
export function fakeCopyCommand({ inPress = true } = {}) {
  const clipboard: string[] = [];
  const execCommand = vi.fn((command: string) => {
    if (command !== "copy" || !inPress) return false;
    const clipboardData = new DataTransfer();
    const event = new ClipboardEvent("copy", {
      bubbles: true,
      cancelable: true,
      clipboardData,
    });
    (document.activeElement ?? document.body).dispatchEvent(event);
    if (event.defaultPrevented)
      clipboard.push(clipboardData.getData("text/plain"));
    return false;
  });
  Object.defineProperty(document, "execCommand", {
    configurable: true,
    value: execCommand,
  });
  return {
    execCommand,
    clipboard,
    remove: () => Reflect.deleteProperty(document, "execCommand"),
  };
}

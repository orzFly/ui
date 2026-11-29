import { toast } from "sonner";

/**
 * How a copy went. `"needs-press"`: the browser let the press that asked for the copy lapse
 * before the text was in hand, so it refused the copy; a press of its own will make it.
 */
export type ClipboardWrite = "copied" | "needs-press" | "unavailable";

/** How an offer ended: copied, refused even in its own press, or closed unpressed. */
export type ClipboardOffer = "copied" | "unavailable" | "dismissed";

/** Longer than a toast's own 4s: reading it and reaching its button is the whole point. */
const OFFER_MS = 10_000;

let offers = 0;
/** The open offer, which a newer one, or a copy made since, closes. */
let open: { id: string; settle: (outcome: ClipboardOffer) => void } | null =
  null;
/** Set while an offer's own press copies, whose copy event closes nothing. */
let pressing = false;

function closeOffer() {
  if (!open) return;
  const { id, settle } = open;
  settle("dismissed");
  toast.dismiss(id);
}

/**
 * Copy through the browser's copy command: a page that is not a secure context, as one served
 * over plain http from another machine is, has no `navigator.clipboard`, but the command still
 * copies there. Browsers run it only during a press, which they stretch for a while after it:
 * about a second in WebKit, about five in Chromium and Firefox.
 */
function copyThroughCommand(text: string): ClipboardWrite {
  if (typeof document === "undefined") return "unavailable";
  if (typeof document.execCommand !== "function") return "unavailable";
  let fired = false;
  let copied = false;
  const fill = (event: ClipboardEvent) => {
    fired = true;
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
  if (copied) return "copied";
  // A refused command fires no copy event, and the press is all it lacks. `userActivation`
  // cannot tell: WebKit still reports it active for seconds after the command stops copying.
  return fired ? "unavailable" : "needs-press";
}

type Clipboard = Navigator["clipboard"] | undefined;

function clipboardOf(): Clipboard {
  return typeof navigator === "undefined" ? undefined : navigator.clipboard;
}

async function writeNow(
  text: string,
  clipboard: Clipboard,
): Promise<ClipboardWrite> {
  // Before any await, while the press that asked for the copy still counts.
  if (!clipboard?.writeText) return copyThroughCommand(text);
  try {
    await clipboard.writeText(text);
    return "copied";
  } catch {
    // Refused, as a document without the focus is, or one whose press has lapsed.
    return copyThroughCommand(text);
  }
}

async function writeLater(
  text: Promise<string>,
  clipboard: Clipboard,
): Promise<ClipboardWrite> {
  if (clipboard?.write && typeof ClipboardItem === "function") {
    // Handed over inside the press, the item keeps it however late its text arrives.
    const blob = text.then((t) => new Blob([t], { type: "text/plain" }));
    blob.catch(() => {});
    try {
      await clipboard.write([new ClipboardItem({ "text/plain": blob })]);
      return "copied";
    } catch {
      // A browser that takes no promise in an item; the text itself may have failed, below.
    }
  }
  return writeNow(await text, clipboard);
}

/**
 * Copy without a word either way: for a component that reports the copy itself, as a view with
 * an `onCopy` does. Text still on its way may be passed as a promise; call this inside the press
 * either way. A copy made closes an open `offerCopy`, whose text it has replaced. Rejects when
 * `text` does.
 */
export async function writeClipboardQuietly(
  text: string | Promise<string>,
): Promise<ClipboardWrite> {
  const own = pressing;
  const clipboard = clipboardOf();
  const outcome = await (typeof text === "string"
    ? writeNow(text, clipboard)
    : writeLater(text, clipboard));
  if (outcome === "copied" && !own) closeOffer();
  return outcome;
}

const UNAVAILABLE = "Clipboard is unavailable in this browser";

/**
 * Offer a copy the browser refused for want of a press (`"needs-press"`): a toast whose Copy
 * button makes it in a press of its own. With `copied`, the toast then says that, or that the
 * copy failed after all; without it, the toast just closes and the caller reports. One offer is
 * open at a time: a newer one, or any copy made meanwhile, closes it as dismissed.
 */
export function offerCopy(
  text: string,
  options: { copied?: string } = {},
): Promise<ClipboardOffer> {
  if (typeof window === "undefined") return Promise.resolve("unavailable");
  closeOffer();
  const id = `orz-copy-offer-${++offers}`;
  return new Promise((resolve) => {
    let done = false;
    const onCopy = () => {
      if (!pressing) closeOffer();
    };
    const settle = (outcome: ClipboardOffer) => {
      if (done) return;
      done = true;
      if (open?.id === id) open = null;
      window.removeEventListener("copy", onCopy, true);
      resolve(outcome);
    };
    open = { id, settle };
    // A copy event anywhere is a newer copy: a selection's, or a view's own.
    window.addEventListener("copy", onCopy, true);
    toast("Ready to copy", {
      id,
      duration: OFFER_MS,
      action: {
        label: "Copy",
        onClick: (event) => {
          // Kept up, to say in its place how the copy went.
          event.preventDefault();
          pressing = true;
          let outcome: Promise<ClipboardWrite>;
          try {
            outcome = writeClipboardQuietly(text);
          } finally {
            pressing = false;
          }
          void outcome.then((written) => {
            const result = written === "copied" ? "copied" : "unavailable";
            settle(result);
            if (options.copied === undefined) toast.dismiss(id);
            else if (result === "copied")
              toast.success(options.copied, { id, action: undefined });
            else toast.error(UNAVAILABLE, { id, action: undefined });
          });
        },
      },
      onDismiss: () => settle("dismissed"),
      onAutoClose: () => settle("dismissed"),
    });
  });
}

/**
 * Copy, saying so only on failure: for a control that shows its own success where the reader is
 * already looking, as a Copy button that turns into a check does. A copy the browser refused for
 * want of a press is offered (`offerCopy`), which says `copied` ("Copied") once made, since the
 * control is no longer where the reader looks. Every other failure is the same one, no clipboard
 * to write to. Resolves to whether the copy was made, offered or not; rejects when `text` does.
 */
export async function writeClipboard(
  text: string | Promise<string>,
  options: { copied?: string } = {},
): Promise<boolean> {
  const outcome = await writeClipboardQuietly(text);
  if (outcome === "copied") return true;
  if (outcome === "needs-press")
    return (
      (await offerCopy(await text, { copied: options.copied ?? "Copied" })) ===
      "copied"
    );
  toast.error(UNAVAILABLE);
  return false;
}

/**
 * Copy and say so. The success message names what was copied — the caller
 * knows that; the failure one does not, because every failure here is the
 * same one: no clipboard to write to. A copy the browser refused for want of a
 * press is offered (`offerCopy`), and says `ok` once made. Resolves to whether
 * the copy was made, so a caller can offer a fallback such as selecting the
 * text; rejects when `text` does.
 */
export async function copyToClipboard(
  text: string | Promise<string>,
  ok: string,
): Promise<boolean> {
  const outcome = await writeClipboardQuietly(text);
  if (outcome === "copied") {
    toast.success(ok);
    return true;
  }
  if (outcome === "needs-press")
    return (await offerCopy(await text, { copied: ok })) === "copied";
  toast.error(UNAVAILABLE);
  return false;
}

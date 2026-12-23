// The `data-slot`s an app writes on elements of its own, or another library on its: a stylesheet
// that finds one of those is no mistake, though a part has the name too. The parts' own are written
// through `slotOf(…)`, never as a string beside the attribute, so none of them counts.

const WRITE_RE =
  /(?:(?<![[\w-])data-slot\\?["'`]?\]?\s*(?:=(?!=)|:|,(?=\s*\\?["'`]))|\bdataset\.slot\s*=(?!=))\s*(?:\\?(["'`])([\w-]+)\\?\1|\{?([^,(){}<>;]*))/g;

const STRING_RE = /(["'`])([\w-]+)\1/g;

/** What a module has to hold for `ownSlots` to find anything in it. */
export const OWN_SLOT_RE = /data-slot|dataset\.slot/;

/**
 * Each name `code` writes as a `data-slot`, in JSX or a template, in the calls either compiles to,
 * or on an element made by hand, both of a condition's included. A selector and a comparison only
 * read one, and give nothing.
 */
export function ownSlots(code: string): string[] {
  return [...code.matchAll(WRITE_RE)].flatMap(([, , name, expression = ""]) =>
    name === undefined
      ? [...expression.matchAll(STRING_RE)].map(([, , each]) => each)
      : [name],
  );
}

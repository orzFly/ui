import { screen } from "@testing-library/react";

const words = (text: string | null | undefined) =>
  (text ?? "").replace(/\s+/g, " ").trim();

/**
 * The name an element has while shown: the words its `aria-labelledby` points at, else its
 * `aria-label`, else its own words.
 */
function shownName(el: HTMLElement): string {
  const ids = el.getAttribute("aria-labelledby");
  if (ids)
    return words(
      ids
        .split(/\s+/)
        .map((id) => el.ownerDocument.getElementById(id)?.textContent)
        .join(" "),
    );
  return words(el.getAttribute("aria-label") ?? el.textContent);
}

/**
 * The one element of `role` named `name`, in sight or held out of it in the ⋯. A role query
 * names nothing under `visibility: hidden`, which the overflow machinery writes on a part it
 * holds out of the flow (`outOfFlow`), as a browser leaves the part out of the accessibility
 * tree; this reads the name the part has while shown.
 */
export function byName(role: string, name: string): HTMLElement {
  const found = screen
    .getAllByRole(role, { hidden: true })
    .filter((el) => shownName(el) === name);
  if (found.length !== 1)
    throw new Error(`${found.length} elements of role ${role} named "${name}"`);
  return found[0] as HTMLElement;
}

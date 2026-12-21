import { partClass } from "../src/names/index.ts";
import { type ButtonQuery, buttonDeclaration } from "./button-css.ts";

export interface DrawnQuery extends ButtonQuery {
  /** Attributes the Button carries for the read (`aria-pressed`, `aria-expanded`). */
  attributes?: Record<string, string>;
  /** Read an element of this tag inside the Button rather than the Button. */
  inside?: string;
}

/**
 * What `classes`, given a bare Button as a caller's utilities, give its `property`: a look's value
 * as orz's Tailwind compiles that class, so a Button's own CSS is held to the classes it was
 * written in rather than to a copy of their values. Throws when the classes set no `property`.
 */
export function drawnBy(
  classes: string,
  property: string,
  { attributes = {}, inside, ...query }: DrawnQuery = {},
): string {
  const button = document.createElement("button");
  button.className = `${partClass("button")} ${classes}`;
  for (const [name, value] of Object.entries(attributes))
    button.setAttribute(name, value);
  const target = inside
    ? button.appendChild(
        inside === "svg"
          ? document.createElementNS("http://www.w3.org/2000/svg", "svg")
          : document.createElement(inside),
      )
    : button;
  document.body.append(button);
  try {
    const won = buttonDeclaration(target, property, query);
    if (won?.layer !== "utilities")
      throw new Error(`${classes} sets no ${property}`);
    return won.value;
  } finally {
    button.remove();
  }
}

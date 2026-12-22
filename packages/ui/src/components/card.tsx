import "#base/card.css";
import "#look/card.css";
import { clsx } from "clsx";
import { Slot } from "radix-ui";
import type * as React from "react";
import type { PartState } from "../contract.ts";
import { partClass } from "../names/index.ts";
import type { SurfaceIntent } from "./intent.ts";

// A pane tab set as the card's content is its head and body: the strip its top row, the panel
// running to its foot. Read by the tab set's slot and variant until Tabs joins the contract, so
// it stays the utility it was, over the card's own padding.
const HELD_PANE_TABS = "has-[>[data-slot=tabs][data-variant=pane]]:py-0";

function Card({
  className,
  size = "default",
  intent,
  ...props
}: React.ComponentProps<"div"> & {
  size?: PartState<"card">["size"];
  /**
   * How the module stands: `success` finished as it should, `warning` wants
   * the reader before it can go on, `danger` failed. Its edge, header and footer take the status
   * colour and its body a wash of it; the title takes the colour's ink and
   * must say the status, which the colour alone does not.
   */
  intent?: SurfaceIntent;
}) {
  return (
    <div
      data-slot="card"
      className={clsx(
        partClass("card", { size, intent }),
        HELD_PANE_TABS,
        className,
      )}
      {...props}
    />
  );
}

/**
 * A region of modules, tiled: the cards it holds, link cards and a contact
 * sheet's frames among them, meet on a hairline, with no gap between them and
 * none round the region, which runs to the edges of the box it fills. One
 * column unless `className` sets the columns and spans. A `ModuleGrid` inside
 * another is a stack of its own cards on the same seams; what is not a card,
 * a title line, stands on the ground between them. Room a short stack leaves
 * under its cards is ground, not a box.
 */
function ModuleGrid({
  className,
  asChild = false,
  ...props
}: React.ComponentProps<"div"> & {
  /** Renders the child element (a `main`, a `section`) as the grid. */
  asChild?: boolean;
}) {
  const Comp = asChild ? Slot.Root : "div";
  return (
    <Comp
      data-slot="module-grid"
      className={clsx(partClass("module-grid"), className)}
      {...props}
    />
  );
}

/**
 * The mark that heads a module, in a card's header, a viewer's toolbar or an
 * overlay's title: the module's icon. With no icon it draws nothing.
 */
function ModuleMarker({
  icon,
  className,
  ...props
}: React.ComponentProps<"span"> & {
  /** An icon, sized by the marker; omitted, there is no marker. */
  icon?: React.ReactNode;
}) {
  if (icon === undefined || icon === null || typeof icon === "boolean")
    return null;
  return (
    <span
      data-slot="module-marker"
      aria-hidden="true"
      className={clsx(partClass("module-marker"), className)}
      {...props}
    >
      {icon}
    </span>
  );
}

/**
 * The card's header, ruled off from the content: the module marker, then the
 * title and the action. It is at least `--card-header-h` tall, which the
 * `Card` sets to a row: a taller header is set there, on the card. It is the
 * `card-header` container, which what it holds may query by its width.
 */
function CardHeader({
  className,
  icon,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  /** The module marker's icon; omitted, the header has none. */
  icon?: React.ReactNode;
}) {
  return (
    <div
      data-slot="card-header"
      className={clsx(partClass("card-header"), className)}
      {...props}
    >
      <ModuleMarker icon={icon} />
      {children}
    </div>
  );
}

function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-title"
      className={clsx(partClass("card-title"), className)}
      {...props}
    />
  );
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={clsx(partClass("card-action"), className)}
      {...props}
    />
  );
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      className={clsx(partClass("card-content"), className)}
      {...props}
    />
  );
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={clsx(partClass("card-footer"), className)}
      {...props}
    />
  );
}

export {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  ModuleGrid,
  ModuleMarker,
};

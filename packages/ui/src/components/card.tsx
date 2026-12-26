import "#base/card.css";
import "#look/card.css";
import { clsx } from "clsx";
import { Slot } from "radix-ui";
import type * as React from "react";
import type { PartState } from "../contract.ts";
import { partClass, slotOf } from "../names/index.ts";
import type { SurfaceIntent } from "./intent.ts";

function Card({
  className,
  size = "default",
  intent,
  ...props
}: React.ComponentProps<"div"> & {
  size?: PartState<"card">["size"];
  /**
   * How the module stands: `success` finished as it should, `warning` wants
   * the reader before it can go on, `danger` failed. The card is a groove in the status colour, its
   * header and footer cut into the groove's two ends and its `CardContent` a block lying between them;
   * the title takes the colour's ink and must say the status, which the colour alone does not.
   */
  intent?: SurfaceIntent;
}) {
  return (
    <div
      data-slot={slotOf("card")}
      className={clsx(partClass("card", { size, intent }), className)}
      {...props}
    />
  );
}

/**
 * A region of modules: one groove the cards it holds stand in as blocks, link
 * cards and a contact sheet's frames among them, a strip of its floor between
 * two of them and round them all. One
 * column unless `className` sets the columns and spans. A `ModuleGrid` inside
 * another is a stack of its own cards on the same floor; what is not a card,
 * a title line, is cut into the floor between them. Room a short stack leaves
 * under its cards is the floor, not a box.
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
      data-slot={slotOf("module-grid")}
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
      data-slot={slotOf("module-marker")}
      aria-hidden="true"
      className={clsx(partClass("module-marker"), className)}
      {...props}
    >
      {icon}
    </span>
  );
}

/**
 * The card's header, at its top: the module marker, then the
 * title and the action. It is at least `--orz-card-header-h` tall, which the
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
      data-slot={slotOf("card-header")}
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
      data-slot={slotOf("card-title")}
      className={clsx(partClass("card-title"), className)}
      {...props}
    />
  );
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot={slotOf("card-action")}
      className={clsx(partClass("card-action"), className)}
      {...props}
    />
  );
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot={slotOf("card-content")}
      className={clsx(partClass("card-content"), className)}
      {...props}
    />
  );
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot={slotOf("card-footer")}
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

import {
  Card,
  CardAction,
  CardHeader,
  CardTitle,
} from "@orz/ui/components/card";
import { Toolbar, ToolbarSpacer } from "@orz/ui/components/toolbar";
import { cn } from "@orz/ui/lib/utils";
import { type ReactNode, useId } from "react";
import { BASE } from "../router.tsx";
import { storybookHref } from "../routes.ts";

/**
 * One module of the home page's mosaic: a card headed by its icon and title,
 * then at the header's end the commands of what it shows, the components it is
 * built from, each linking to its Storybook page, and the action.
 */
export function HomeModule({
  icon,
  title,
  api = [],
  commands,
  action,
  className,
  children,
}: {
  icon: ReactNode;
  title: ReactNode;
  /** Storybook titles of the components the module is built from. */
  api?: readonly string[];
  /**
   * The commands a viewer in the module lends it, as toolbar parts wrapped in nothing: they take
   * a block header's size and order, and go into a ⋯ when short of room.
   */
  commands?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <Card className={cn("min-w-0 gap-0 py-0", className)}>
      <CardHeader icon={icon}>
        <CardTitle id={titleId}>
          <h2>{title}</h2>
        </CardTitle>
        {(api.length > 0 || action || commands) && (
          <CardAction
            // A bar measures the room it is given against its parts, so with
            // commands the action takes what the title leaves rather than
            // what its contents ask for. Short of room the commands go into
            // the bar's ⋯, which it always keeps room for; only past that
            // does the action wrap onto a line of its own, words whole.
            className={cn(
              "gap-3",
              commands !== undefined && "flex-1 whitespace-nowrap",
            )}
          >
            {commands !== undefined && (
              <Toolbar
                data-pagefind-ignore
                size="xs"
                pane={false}
                aria-labelledby={titleId}
                className="w-0 min-w-control-xs flex-1 p-0"
              >
                <ToolbarSpacer />
                {commands}
              </Toolbar>
            )}
            {api.length > 0 && (
              <span data-pagefind-ignore className="text-muted-foreground">
                {api.map((storyTitle, index) => (
                  <span key={storyTitle}>
                    {index > 0 && " · "}
                    <a
                      href={storybookHref(BASE, storyTitle)}
                      className="hover:text-foreground hover:underline"
                    >
                      {storyTitle.split("/").at(-1)}
                    </a>
                  </span>
                ))}
              </span>
            )}
            {action}
          </CardAction>
        )}
      </CardHeader>
      {children}
    </Card>
  );
}

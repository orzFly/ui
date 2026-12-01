import { Button } from "@orz/ui/components/button";
import { Card, ModuleGrid } from "@orz/ui/components/card";
import { EmptyState } from "@orz/ui/components/empty-state";
import { CompassIcon } from "lucide-react";
import { useId } from "react";
import { DEFAULT_WORKSPACE, SECTIONS } from "./location.ts";
import { PageHead, PlaceLink, useAdmin } from "./parts.tsx";

/** A place the address names that is not there: what it asked for, and a way back. */
function NotFound({ titleId }: { titleId: string }) {
  const { place, state, workspace } = useAdmin();
  const home = state[DEFAULT_WORKSPACE];
  return (
    <>
      <PageHead id={titleId} title="Not found" />
      <Card>
        <EmptyState
          icon={CompassIcon}
          title={
            workspace
              ? `No section called "${place.section}"`
              : `No workspace called "${place.workspace}"`
          }
          action={
            <Button variant="outline" asChild>
              {workspace ? (
                <PlaceLink
                  to={{ workspace: workspace.id, section: "overview" }}
                >
                  Go to Overview
                </PlaceLink>
              ) : (
                <PlaceLink to={{ workspace: home.id, section: "overview" }}>
                  Go to {home.name}
                </PlaceLink>
              )}
            </Button>
          }
          className="py-10"
        />
      </Card>
    </>
  );
}

/** The page under the bar: its title line on the ground, then the section's modules. */
export function Page() {
  const { place, workspace } = useAdmin();
  const titleId = useId();
  const section = SECTIONS.find(({ id }) => id === place.section);
  return (
    // The box scrolls under the bar, and the modules lay their columns out by its width, which
    // the About panel and full screen change, rather than the window's.
    <div className="@container min-h-0 flex-1 overflow-y-auto">
      <ModuleGrid asChild>
        <section aria-labelledby={titleId}>
          {!workspace || !section ? (
            <NotFound titleId={titleId} />
          ) : (
            <PageHead id={titleId} title={section.label} />
          )}
        </section>
      </ModuleGrid>
    </div>
  );
}

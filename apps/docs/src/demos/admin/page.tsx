import { Button } from "@orz/ui/components/button";
import { Card, ModuleGrid } from "@orz/ui/components/card";
import { EmptyState } from "@orz/ui/components/empty-state";
import { CompassIcon } from "lucide-react";
import { type ReactNode, useId } from "react";
import { AuditLog } from "./audit-log.tsx";
import { DEFAULT_WORKSPACE, SECTIONS } from "./location.ts";
import { Members } from "./members.tsx";
import { Overview } from "./overview.tsx";
import { PageHead, PlaceLink, useAdmin } from "./parts.tsx";
import { Usage } from "./usage.tsx";
import { WorkspaceSettings } from "./workspace-settings.tsx";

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
export function Page({
  draft,
  onDraft,
}: {
  /** Settings' name as typed and not saved. */
  draft: string | null;
  onDraft: (name: string | null) => void;
}) {
  const { place, workspace } = useAdmin();
  const titleId = useId();
  const section = SECTIONS.find(({ id }) => id === place.section);
  let body: ReactNode;
  if (!workspace || !section) body = <NotFound titleId={titleId} />;
  else if (section.id === "overview") body = <Overview titleId={titleId} />;
  else if (section.id === "members") body = <Members titleId={titleId} />;
  else if (section.id === "usage") body = <Usage titleId={titleId} />;
  else if (section.id === "audit-log") body = <AuditLog titleId={titleId} />;
  else {
    body = (
      <WorkspaceSettings titleId={titleId} draft={draft} onDraft={onDraft} />
    );
  }
  return (
    // The box scrolls under the bar, and the modules lay their columns out by its width, which
    // the About panel and full screen change, rather than the window's.
    <div className="@container min-h-0 flex-1 overflow-y-auto">
      <ModuleGrid asChild>
        {/* Keyed by the place, so a section's own state (a search, a load) starts afresh in
            each workspace. */}
        <section
          key={`${place.workspace}/${place.section}`}
          aria-labelledby={titleId}
        >
          {body}
        </section>
      </ModuleGrid>
    </div>
  );
}

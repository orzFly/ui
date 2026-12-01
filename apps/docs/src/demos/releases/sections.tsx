import { Button } from "@orz/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ModuleGrid,
} from "@orz/ui/components/card";
import { EmptyState } from "@orz/ui/components/empty-state";
import {
  LinkCard,
  LinkCardDescription,
  LinkCardLabel,
  LinkCardTitle,
} from "@orz/ui/components/link-card";
import { LoadFailure } from "@orz/ui/components/load-failure";
import { Timestamp } from "@orz/ui/components/timestamp";
import { ServerIcon, ShieldCheckIcon, SirenIcon } from "lucide-react";
import { useState } from "react";
import {
  type Incident,
  openIncidents,
  type Release,
  SERVICES,
  UNREACHABLE,
} from "./data.ts";
import { Heading } from "./headings.tsx";
import {
  PlaceLink,
  ServiceBadge,
  StatusBadge,
  searchFor,
  useNavigation,
} from "./parts.tsx";

/** Each service with what it runs now, a link to its releases; one whose status page will not answer. */
export function ServicesSection({
  releases,
}: {
  releases: readonly Release[];
}) {
  const [retrying, setRetrying] = useState(false);
  return (
    <ModuleGrid className="sm:grid-cols-2 xl:grid-cols-3">
      {SERVICES.map((service) => {
        if (service === UNREACHABLE) {
          return (
            <Card key={service}>
              <CardHeader icon={<ServerIcon />}>
                <CardTitle>
                  <Heading>{service}</Heading>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <LoadFailure
                  message={`Couldn't reach ${service}'s status page.`}
                  detail="503 Service Unavailable"
                  retrying={retrying}
                  onRetry={() => {
                    setRetrying(true);
                    setTimeout(() => setRetrying(false), 900);
                  }}
                />
              </CardContent>
            </Card>
          );
        }
        const latest = releases.find((each) => each.service === service);
        return (
          <LinkCard key={service} asChild>
            <PlaceLink to={searchFor(`service:${service}`)}>
              <LinkCardLabel>
                <ServiceBadge service={service} />
              </LinkCardLabel>
              <LinkCardTitle>{service}.app.example</LinkCardTitle>
              {latest && (
                <LinkCardDescription className="flex flex-wrap items-center gap-2">
                  <span className="font-mono">{latest.version}</span>
                  <StatusBadge release={latest} />
                  <Timestamp value={latest.at} format="relative" />
                </LinkCardDescription>
              )}
            </PlaceLink>
          </LinkCard>
        );
      })}
    </ModuleGrid>
  );
}

/** The incidents still open, each a card; none, and the one closed last. */
export function IncidentsSection({
  incidents,
}: {
  incidents: readonly Incident[];
}) {
  const { place } = useNavigation();
  const open = openIncidents(incidents);
  const failing = {
    ...place,
    section: "releases" as const,
    view: "failing" as const,
  };
  if (open.length === 0) {
    const last = incidents
      .map((incident) => incident.closed)
      .filter((closed) => closed !== undefined)
      .sort()
      .at(-1);
    return (
      <div className="grid h-full place-content-center p-8">
        <EmptyState
          icon={ShieldCheckIcon}
          title="No open incidents"
          action={
            <Button asChild variant="outline" size="sm">
              <PlaceLink to={failing}>Show failing releases</PlaceLink>
            </Button>
          }
        >
          {last && (
            <>
              The last one closed <Timestamp value={last} format="relative" />.
            </>
          )}
        </EmptyState>
      </div>
    );
  }
  return (
    <ModuleGrid className="sm:grid-cols-2">
      {open.map((incident) => (
        <Card key={incident.id}>
          <CardHeader icon={<SirenIcon />}>
            <CardTitle>
              <Heading>{incident.title}</Heading>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-2 text-muted-foreground text-ui-sm">
            <ServiceBadge service={incident.service} />
            Opened <Timestamp value={incident.opened} format="relative" />
          </CardContent>
        </Card>
      ))}
    </ModuleGrid>
  );
}

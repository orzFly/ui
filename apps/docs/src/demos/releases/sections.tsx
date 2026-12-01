import { Button } from "@orz/ui/components/button";
import { EmptyState } from "@orz/ui/components/empty-state";
import { LoadFailure } from "@orz/ui/components/load-failure";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@orz/ui/components/table";
import { Timestamp } from "@orz/ui/components/timestamp";
import { ShieldCheckIcon } from "lucide-react";
import { useState } from "react";
import {
  type Incident,
  openIncidents,
  type Release,
  SERVICES,
  UNREACHABLE,
} from "./data.ts";
import {
  PlaceLink,
  ServiceBadge,
  StatusBadge,
  searchFor,
  useNavigation,
} from "./parts.tsx";

const LINK =
  "font-medium outline-none hover:underline focus-visible:underline focus-visible:focus-ring";

/**
 * Each service a row of the pane: its name a link to its releases, then what it runs now; one
 * whose status page will not answer says so in its row.
 */
export function ServicesSection({
  releases,
}: {
  releases: readonly Release[];
}) {
  const [retrying, setRetrying] = useState(false);
  return (
    <Table>
      <TableHeader className="sticky top-0 z-10">
        <TableRow>
          <TableHead className="pl-3">Service</TableHead>
          <TableHead>Address</TableHead>
          <TableHead className="w-full pr-3">Running</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {SERVICES.map((service) => {
          const latest = releases.find((each) => each.service === service);
          return (
            <TableRow key={service}>
              <TableCell className="pl-3">
                <PlaceLink
                  to={searchFor(`service:${service}`)}
                  className={LINK}
                >
                  {service}
                </PlaceLink>
              </TableCell>
              <TableCell className="text-muted-foreground">
                {service}.app.example
              </TableCell>
              <TableCell className="pr-3">
                {service === UNREACHABLE ? (
                  <LoadFailure
                    message={`Couldn't reach ${service}'s status page.`}
                    detail="503 Service Unavailable"
                    retrying={retrying}
                    onRetry={() => {
                      setRetrying(true);
                      setTimeout(() => setRetrying(false), 900);
                    }}
                  />
                ) : (
                  latest && (
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-mono">{latest.version}</span>
                      <StatusBadge release={latest} />
                      <Timestamp value={latest.at} format="relative" />
                    </span>
                  )
                )}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

/** The incidents still open, a row each; none, and the one closed last. */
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
    <Table>
      <TableHeader className="sticky top-0 z-10">
        <TableRow>
          <TableHead className="w-full pl-3">Incident</TableHead>
          <TableHead>Service</TableHead>
          <TableHead className="pr-3">Opened</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {open.map((incident) => (
          <TableRow key={incident.id}>
            <TableCell className="pl-3 font-medium">{incident.title}</TableCell>
            <TableCell>
              <ServiceBadge service={incident.service} />
            </TableCell>
            <TableCell className="pr-3 text-muted-foreground">
              <Timestamp value={incident.opened} format="relative" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

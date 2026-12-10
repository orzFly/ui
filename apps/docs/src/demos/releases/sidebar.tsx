import { Badge } from "@orz/ui/components/badge";
import { GroupHeading } from "@orz/ui/components/group-heading";
import {
  NavList,
  NavListCount,
  NavListFrame,
  NavListGroup,
  NavListGroupContent,
  NavListGroupToggle,
  NavListHeading,
  NavListItem,
  NavListLink,
} from "@orz/ui/components/nav-list";
import { Toggle } from "@orz/ui/components/toggle";
import {
  CircleAlertIcon,
  FlameIcon,
  LayersIcon,
  type LucideIcon,
  RefreshCwIcon,
  UserIcon,
} from "lucide-react";
import { useId } from "react";
import {
  ENVS,
  type Env,
  PLACES,
  type Release,
  SERVICES,
  type Service,
  type View,
} from "./data.ts";
import { Heading } from "./headings.tsx";
import { PlaceLink, useNavigation } from "./parts.tsx";

const SAVED: { view: View; title: string; Icon: LucideIcon }[] = [
  { view: "mine", title: "My releases", Icon: UserIcon },
  { view: "failing", title: "Failing", Icon: CircleAlertIcon },
  { view: "rolling", title: "In flight", Icon: RefreshCwIcon },
  { view: "hotfixes", title: "Hotfixes", Icon: FlameIcon },
];

/** The environments, the team's saved views and the services: where the list narrows from. */
export function Sidebar({
  releases,
  services,
  onServices,
  envColors,
}: {
  /** Every release loaded, for the counts. */
  releases: readonly Release[];
  services: readonly Service[];
  onServices: (services: Service[]) => void;
  envColors: Record<Env, string>;
}) {
  const { place } = useNavigation();
  const servicesId = useId();
  const count = (view: View) => releases.filter(PLACES[view]).length;
  // A place shows the list of releases, with the open release kept.
  const to = (view: View) => ({ ...place, section: "releases" as const, view });
  const current = (view: View) =>
    place.section === "releases" && place.view === view;
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 py-1">
      <NavListFrame className="flex min-h-0 flex-1 flex-col">
        <nav aria-label="Releases" className="min-h-0 flex-1 overflow-y-auto">
          <NavList>
            <NavListItem>
              <NavListLink current={current("all")} asChild>
                <PlaceLink to={to("all")}>
                  <LayersIcon />
                  All releases
                  <NavListCount>{count("all")}</NavListCount>
                </PlaceLink>
              </NavListLink>
            </NavListItem>
            {ENVS.map((env) => (
              <NavListItem key={env}>
                <NavListLink current={current(env)} depth={1} asChild>
                  <PlaceLink to={to(env)}>
                    <Badge variant="dot" color={envColors[env]}>
                      {env}
                    </Badge>
                    <NavListCount>{count(env)}</NavListCount>
                  </PlaceLink>
                </NavListLink>
              </NavListItem>
            ))}
          </NavList>
          <NavListGroup defaultOpen>
            <NavListHeading asChild className="mt-3">
              <Heading>
                <NavListGroupToggle>Saved views</NavListGroupToggle>
              </Heading>
            </NavListHeading>
            <NavListGroupContent>
              <NavList>
                {SAVED.map(({ view, title, Icon }) => (
                  <NavListItem key={view}>
                    <NavListLink current={current(view)} asChild>
                      <PlaceLink to={to(view)}>
                        <Icon />
                        {title}
                        <NavListCount>{count(view)}</NavListCount>
                      </PlaceLink>
                    </NavListLink>
                  </NavListItem>
                ))}
              </NavList>
            </NavListGroupContent>
          </NavListGroup>
        </nav>
      </NavListFrame>
      <fieldset aria-labelledby={servicesId} className="grid gap-1.5 px-1">
        <GroupHeading id={servicesId} asChild>
          <Heading>Services</Heading>
        </GroupHeading>
        <div className="flex flex-wrap gap-1">
          {SERVICES.map((service) => (
            <Toggle
              key={service}
              pressed={services.includes(service)}
              onPressedChange={(on) =>
                onServices(
                  on
                    ? [...services, service]
                    : services.filter((each) => each !== service),
                )
              }
            >
              {service}
            </Toggle>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

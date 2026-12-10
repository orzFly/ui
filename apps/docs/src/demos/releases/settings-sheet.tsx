import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import { CopyButton } from "@orz/ui/components/copy-button";
import { Field } from "@orz/ui/components/field";
import { GroupHeading } from "@orz/ui/components/group-heading";
import { Input } from "@orz/ui/components/input";
import { List, ListItem } from "@orz/ui/components/list";
import {
  moveItem,
  Reorder,
  ReorderButtons,
  ReorderHandle,
  ReorderItem,
} from "@orz/ui/components/reorder";
import { Separator } from "@orz/ui/components/separator";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@orz/ui/components/sheet";
import { Skeleton } from "@orz/ui/components/skeleton";
import { Switch } from "@orz/ui/components/switch";
import { ThemeMenu } from "@orz/ui/components/theme-menu";
import { useTheme } from "@orz/ui/theme";
import { ClientOnly } from "../../hydrated.tsx";
import { type Env, HOSTS } from "./data.ts";
import { Heading } from "./headings.tsx";

const WEBHOOK = "https://hooks.app.example/releases/orz_pat_fallback";

function ThemeRow({ id }: { id: string }) {
  const { theme } = useTheme();
  return (
    <ThemeMenu
      trigger={({ Icon, label }) => (
        <Button
          id={id}
          variant="outline"
          size="sm"
          aria-label={`${label}: ${theme.label}`}
        >
          <Icon />
          {theme.label}
        </Button>
      )}
    />
  );
}

/** The team's settings: the order releases are promoted in, alerts and the look. */
export function SettingsSheet({
  open,
  onOpenChange,
  order,
  onOrder,
  envColors,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: readonly Env[];
  onOrder: (order: Env[]) => void;
  envColors: Record<Env, string>;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Settings</SheetTitle>
          <SheetDescription className="sr-only">
            The promotion order, alerts and webhook the team shares, and your
            theme
          </SheetDescription>
        </SheetHeader>
        <Separator />
        <SheetBody className="grid content-start gap-5 p-4">
          <section className="grid gap-2">
            <GroupHeading asChild>
              <Heading offset={1}>Promotion order</Heading>
            </GroupHeading>
            <List purpose="collection" framed>
              <Reorder
                items={[...order]}
                onMove={(move) => onOrder(moveItem([...order], move))}
                asChild
              >
                <ul>
                  {order.map((env) => (
                    <ListItem key={env} asChild>
                      <ReorderItem id={env} name={env} asChild>
                        <li className="flex min-h-row items-center gap-2 pr-1">
                          <ReorderHandle />
                          <span className="flex min-w-0 flex-1 items-center gap-2">
                            <Badge variant="dot" color={envColors[env]}>
                              {env}
                            </Badge>
                            <span className="truncate text-muted-foreground text-ui-sm">
                              {HOSTS[env]}
                            </span>
                          </span>
                          <ReorderButtons />
                        </li>
                      </ReorderItem>
                    </ListItem>
                  ))}
                </ul>
              </Reorder>
            </List>
          </section>
          <section className="grid">
            <GroupHeading asChild>
              <Heading offset={1}>Alerts</Heading>
            </GroupHeading>
            <Field purpose="setting" label="A release fails" className="py-2">
              <Switch defaultChecked />
            </Field>
            <Separator purpose="row" />
            <Field
              purpose="setting"
              label="A gate is close to breaking"
              info="When a metric in a release's gate comes within a tenth of its limit."
              className="py-2"
            >
              <Switch defaultChecked />
            </Field>
            <Separator purpose="row" />
            <Field
              purpose="setting"
              label="Every step of every release"
              className="py-2"
            >
              <Switch />
            </Field>
          </section>
          <section className="grid gap-2">
            <GroupHeading asChild>
              <Heading offset={1}>Webhook</Heading>
            </GroupHeading>
            <div className="flex items-center gap-1">
              <Input
                aria-label="Webhook address"
                readOnly
                value={WEBHOOK}
                className="min-w-0 flex-1 font-mono"
              />
              <CopyButton
                text={WEBHOOK}
                aria-label="Copy the webhook address"
              />
            </div>
          </section>
          <section className="grid gap-2">
            <GroupHeading asChild>
              <Heading offset={1}>Look</Heading>
            </GroupHeading>
            <Field purpose="setting" label="Theme">
              {(control) => (
                <ClientOnly
                  fallback={
                    <Skeleton
                      className="h-control-sm w-28"
                      aria-hidden="true"
                    />
                  }
                >
                  <ThemeRow id={control.id} />
                </ClientOnly>
              )}
            </Field>
          </section>
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}

import { CI_RUN } from "@orz/fixtures/ci-run.ts";
import { file, textFile } from "@orz/fixtures/files.ts";
import { ColorPickerPopover } from "@orz/ui/components/color-picker";
import { HighlightedInput } from "@orz/ui/components/highlighted-input";
import { InfoPopover } from "@orz/ui/components/info-popover";
import { InlineCode } from "@orz/ui/components/inline-code";
import { Input } from "@orz/ui/components/input";
import { Label } from "@orz/ui/components/label";
import { NumberInput } from "@orz/ui/components/number-input";
import { RadioGroup, RadioGroupItem } from "@orz/ui/components/radio-group";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@orz/ui/components/select";
import { Separator } from "@orz/ui/components/separator";
import { Slider } from "@orz/ui/components/slider";
import { Switch } from "@orz/ui/components/switch";
import { Textarea } from "@orz/ui/components/textarea";
import { Timestamp } from "@orz/ui/components/timestamp";
import {
  Toolbar,
  ToolbarButton,
  ToolbarItem,
  ToolbarSpacer,
} from "@orz/ui/components/toolbar";
import {
  type AttachmentItem,
  AttachmentList,
} from "@orz/ui-content/attachment";
import { type ReactNode, useId, useMemo } from "react";
import { useHydrated } from "../../hydrated.tsx";
import { ENV_COLORS, logOf, type Release } from "./data.ts";
import { Author, EnvName } from "./parts.tsx";

/** The release's plan, as the Overview edits it and Save keeps it. */
export interface Plan {
  title: string;
  rollout: number;
  bake: number;
  strategy: "canary" | "rolling" | "blue-green";
  region: string;
  gate: string;
  envColor: string;
  pause: boolean;
  notify: boolean;
  summary: string;
}

export function planOf(release: Release, envColor: string): Plan {
  return {
    title: release.title,
    rollout: release.rollout,
    bake: 10,
    strategy: "canary",
    region: "all",
    gate: "error_rate < 0.5% && p95_ms < 300",
    envColor,
    pause: true,
    notify: release.env === "production",
    summary:
      "One retry after a short pause covers the common blip without hiding a real outage.",
  };
}

export const samePlan = (a: Plan, b: Plan) =>
  (Object.keys(a) as (keyof Plan)[]).every((key) => a[key] === b[key]);

/** The colours an environment is usually given. */
const SWATCHES = [
  "oklch(0.577 0.215 27.3)",
  "oklch(0.705 0.187 47.6)",
  "oklch(0.769 0.165 70.1)",
  "oklch(0.627 0.17 149.2)",
  "oklch(0.6 0.118 184.7)",
  "oklch(0.623 0.188 259.8)",
  "oklch(0.558 0.252 302.3)",
  "oklch(0.551 0.027 264.4)",
];

const STRATEGIES: { value: Plan["strategy"]; label: string }[] = [
  { value: "canary", label: "Canary" },
  { value: "rolling", label: "Rolling" },
  { value: "blue-green", label: "Blue-green" },
];

/** Metrics in the primary, operators quiet, the rest as typed. */
function gateText(text: string) {
  return text
    .split(/(\s+|&&|\|\||[<>]=?|==|\d[\d.]*%?|[a-z_][a-z0-9_]*)/)
    .map((piece, i) => {
      const className = /^[a-z_]/.test(piece)
        ? "text-primary"
        : /^(&&|\|\||[<>]=?|==)$/.test(piece)
          ? "text-muted-foreground"
          : undefined;
      return (
        // biome-ignore lint/suspicious/noArrayIndexKey: the pieces are positional
        <span key={i} className={className}>
          {piece}
        </span>
      );
    });
}

function Field({
  id,
  label,
  info,
  children,
  className,
}: {
  id: string;
  label: string;
  info?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className ?? "grid gap-1.5"}>
      <div className="flex items-center gap-1">
        <Label htmlFor={id}>{label}</Label>
        {info && (
          <InfoPopover label={`About ${label.toLowerCase()}`}>
            {info}
          </InfoPopover>
        )}
      </div>
      {children}
    </div>
  );
}

/**
 * What the run left to look at: its last job's log and recording, and the screenshot of the page
 * the change touched. Each opens in the viewer, which pages through the rest.
 */
function Evidence({ release }: { release: Release }) {
  const items = useMemo<AttachmentItem[]>(() => {
    const at = (seconds: number) =>
      new Date(Date.parse(release.at) + seconds * 1000).toISOString();
    const last = logOf(release).at(-1);
    return [
      ...(last
        ? [
            {
              ...textFile(`${last.id}.log`, "text/x-log", last.log),
              key: "log",
              createdAt: at(last.duration),
            },
          ]
        : []),
      {
        ...textFile("test.cast", "application/x-asciicast", CI_RUN.cast),
        key: "cast",
        createdAt: at(7),
      },
      {
        ...file("settings-after.svg"),
        key: "screenshot",
        createdAt: at(9),
      },
    ];
  }, [release]);
  // A blob address exists in the browser alone, so the prerender and the first render link nowhere.
  const hydrated = useHydrated();
  return (
    <AttachmentList
      items={
        hydrated ? items : items.map((item) => ({ ...item, url: undefined }))
      }
      title="Evidence"
    />
  );
}

/** What the release is: its facts, then its plan as a form. */
export function Overview({
  release,
  plan,
  saved,
  envColor,
  onChange,
  onSave,
  onDiscard,
  authorCount,
}: {
  release: Release;
  plan: Plan;
  saved: Plan;
  /** The environment's colour as saved, which the facts show. */
  envColor: string;
  onChange: (patch: Partial<Plan>) => void;
  onSave: () => void;
  onDiscard: () => void;
  authorCount: number;
}) {
  const dirty = !samePlan(plan, saved);
  const base = useId();
  const id = (name: string) => `${base}-${name}`;
  return (
    <form
      className="flex min-h-full flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1.5 p-3 text-ui">
        <dt className="text-muted-foreground">Shipped by</dt>
        <dd>
          <Author login={release.author} count={authorCount} withName />
        </dd>
        <dt className="text-muted-foreground">Started</dt>
        <dd>
          <Timestamp value={release.at} />
        </dd>
        <dt className="text-muted-foreground">To</dt>
        <dd>
          <EnvName env={release.env} color={envColor} />
        </dd>
        <dt className="text-muted-foreground">Commit</dt>
        <dd>
          <InlineCode>{release.commit}</InlineCode>
        </dd>
      </dl>
      <div className="px-3 pb-3">
        <Evidence release={release} />
      </div>
      <Separator />
      <div className="grid gap-4 p-3">
        <Field id={id("title")} label="Title">
          <Input
            id={id("title")}
            value={plan.title}
            onChange={(event) => onChange({ title: event.target.value })}
          />
        </Field>
        <Field
          id={id("rollout")}
          label="Traffic"
          info="The share of requests the new version takes. The rest stay on the version before it."
        >
          <div className="flex items-center gap-3">
            <Slider
              aria-label="Traffic"
              min={0}
              max={100}
              step={5}
              value={[plan.rollout]}
              onValueChange={([rollout]) => onChange({ rollout })}
              className="flex-1"
            />
            <div className="flex items-center gap-1.5">
              <NumberInput
                id={id("rollout")}
                min={0}
                max={100}
                step={5}
                value={plan.rollout}
                onValueChange={(rollout) => onChange({ rollout })}
                className="w-20 touch:w-32"
              />
              <span className="text-muted-foreground text-ui">%</span>
            </div>
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id={id("bake")} label="Bake for">
            <div className="flex items-center gap-1.5">
              <NumberInput
                id={id("bake")}
                min={0}
                max={120}
                value={plan.bake}
                onValueChange={(bake) => onChange({ bake })}
                className="w-20 touch:w-32"
              />
              <span className="text-muted-foreground text-ui">min</span>
            </div>
          </Field>
          <Field id={id("region")} label="Regions">
            <Select
              value={plan.region}
              onValueChange={(region) => onChange({ region })}
            >
              <SelectTrigger id={id("region")} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Every region</SelectItem>
                <SelectGroup>
                  <SelectLabel>One at a time</SelectLabel>
                  <SelectItem value="eu-west">eu-west</SelectItem>
                  <SelectItem value="us-east">us-east</SelectItem>
                  <SelectItem value="ap-south">ap-south</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        </div>
        <fieldset className="grid gap-1.5">
          <legend className="mb-1.5 font-medium text-ui">Strategy</legend>
          <RadioGroup
            aria-label="Strategy"
            value={plan.strategy}
            onValueChange={(strategy) =>
              onChange({ strategy: strategy as Plan["strategy"] })
            }
            className="flex flex-wrap gap-x-4 gap-y-2"
          >
            {STRATEGIES.map(({ value, label }) => (
              <div key={value} className="flex items-center gap-2">
                <RadioGroupItem value={value} id={id(`strategy-${value}`)} />
                <Label htmlFor={id(`strategy-${value}`)}>{label}</Label>
              </div>
            ))}
          </RadioGroup>
        </fieldset>
        <Field
          id={id("gate")}
          label="Promote when"
          info="Read every minute while the release bakes, over the last 5 minutes of the canary's traffic. A broken gate rolls the release back."
        >
          <HighlightedInput
            id={id("gate")}
            value={plan.gate}
            onValueChange={(gate) => onChange({ gate })}
            render={gateText}
            className="font-mono"
          />
        </Field>
        <Field id={id("color")} label="Environment colour">
          <ColorPickerPopover
            aria-label={`Colour of ${release.env}`}
            value={plan.envColor}
            onValueChange={(envColor) => onChange({ envColor })}
            swatches={SWATCHES}
            resetValue={ENV_COLORS[release.env]}
            alpha={false}
            align="start"
          />
        </Field>
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor={id("pause")}>
              Pause when the error budget burns
            </Label>
            <Switch
              id={id("pause")}
              checked={plan.pause}
              onCheckedChange={(pause) => onChange({ pause })}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor={id("notify")}>Post each step to #releases</Label>
            <Switch
              id={id("notify")}
              checked={plan.notify}
              onCheckedChange={(notify) => onChange({ notify })}
            />
          </div>
        </div>
        <Field id={id("summary")} label="Summary">
          <Textarea
            id={id("summary")}
            rows={3}
            value={plan.summary}
            onChange={(event) => onChange({ summary: event.target.value })}
          />
        </Field>
      </div>
      {/* Held at the foot of the panel that scrolls. The box sticks rather than the bar, whose
          position a style may set for what it draws. */}
      <div className="sticky bottom-0 mt-auto">
        <Toolbar
          aria-label="Plan"
          size="sm"
          edge="top"
          className="bg-background px-3 py-2"
        >
          {dirty && (
            <ToolbarItem>
              <span className="text-muted-foreground text-ui-sm">
                Unsaved changes
              </span>
            </ToolbarItem>
          )}
          <ToolbarSpacer />
          <ToolbarButton
            type="button"
            variant="outline"
            disabled={!dirty}
            onClick={onDiscard}
          >
            Discard
          </ToolbarButton>
          <ToolbarButton
            type="submit"
            variant="default"
            priority="pin"
            disabled={!dirty}
          >
            Save plan
          </ToolbarButton>
        </Toolbar>
      </div>
    </form>
  );
}

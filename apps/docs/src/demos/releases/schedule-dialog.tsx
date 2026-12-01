import { Button } from "@orz/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@orz/ui/components/dialog";
import { Label } from "@orz/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@orz/ui/components/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orz/ui/components/select";
import { useId, useState } from "react";
import { ENVS, type Env } from "./data.ts";

/** When a deploy can wait for: an hour, the evening's quiet, the next morning. */
const WINDOWS = [
  { id: "hour", label: "In an hour", hours: 1 },
  { id: "evening", label: "Tonight", hours: 7 },
  { id: "morning", label: "Tomorrow morning", hours: 18 },
] as const;

/** Picks where and when main is deployed later; Schedule queues it for then. */
export function ScheduleDialog({
  open,
  onOpenChange,
  defaultEnv,
  now,
  onSchedule,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultEnv: Env;
  /** The console's clock, which the windows count from. */
  now: number;
  onSchedule: (env: Env, at: string) => void;
}) {
  const id = useId();
  const [env, setEnv] = useState<Env>(defaultEnv);
  const [window, setWindow] = useState<string>("evening");
  const hours = WINDOWS.find((each) => each.id === window)?.hours ?? 1;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setEnv(defaultEnv);
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Schedule a deploy of main</DialogTitle>
        </DialogHeader>
        <form
          id={`${id}-form`}
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            onSchedule(env, new Date(now + hours * 3_600_000).toISOString());
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-env`}>To</Label>
            <Select value={env} onValueChange={(next) => setEnv(next as Env)}>
              <SelectTrigger id={`${id}-env`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ENVS.map((each) => (
                  <SelectItem key={each} value={each}>
                    {each}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1.5 font-medium text-ui">When</legend>
            <RadioGroup
              aria-label="When"
              value={window}
              onValueChange={setWindow}
            >
              {WINDOWS.map((each) => (
                <div key={each.id} className="flex items-center gap-2">
                  <RadioGroupItem value={each.id} id={`${id}-${each.id}`} />
                  <Label htmlFor={`${id}-${each.id}`}>{each.label}</Label>
                </div>
              ))}
            </RadioGroup>
          </fieldset>
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button type="submit" form={`${id}-form`}>
            Schedule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

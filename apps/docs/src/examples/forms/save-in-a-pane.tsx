import { Field } from "@orz/ui/components/field";
import { Frame } from "@orz/ui/components/frame";
import { Input } from "@orz/ui/components/input";
import { SaveBar } from "@orz/ui/components/save-bar";
import { Textarea } from "@orz/ui/components/textarea";
import { useState } from "react";
import { toast } from "sonner";

const PLAN = {
  title: "Retry a failed fetch once",
  region: "eu-west",
  gate: "error_rate < 0.5%",
  summary:
    "One retry after a short pause covers the common blip without hiding a real outage.",
};

export function SaveInAPane() {
  const [saved, setSaved] = useState(PLAN);
  const [draft, setDraft] = useState(PLAN);
  const dirty = (Object.keys(PLAN) as (keyof typeof PLAN)[]).some(
    (key) => draft[key] !== saved[key],
  );
  const edit = (next: Partial<typeof PLAN>) =>
    setDraft((was) => ({ ...was, ...next }));
  return (
    <Frame className="max-w-md">
      <div className="h-72 overflow-y-auto">
        <form
          className="flex min-h-full flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            setSaved(draft);
            toast.success("Plan saved");
          }}
        >
          <div className="grid gap-4 p-3">
            <Field label="Title">
              <Input
                value={draft.title}
                onChange={(event) => edit({ title: event.target.value })}
              />
            </Field>
            <Field label="Region">
              <Input
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={draft.region}
                onChange={(event) => edit({ region: event.target.value })}
              />
            </Field>
            <Field label="Promote when">
              <Input
                className="font-mono"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={draft.gate}
                onChange={(event) => edit({ gate: event.target.value })}
              />
            </Field>
            <Field label="Summary">
              <Textarea
                rows={4}
                value={draft.summary}
                onChange={(event) => edit({ summary: event.target.value })}
              />
            </Field>
          </div>
          <SaveBar
            dirty={dirty}
            onDiscard={() => setDraft(saved)}
            saveLabel="Save plan"
          />
        </form>
      </div>
    </Frame>
  );
}

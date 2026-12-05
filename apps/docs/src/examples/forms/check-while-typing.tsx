import { INBOX_ME, INBOX_PEOPLE } from "@orz/fixtures/inbox.ts";
import { Button } from "@orz/ui/components/button";
import { Field } from "@orz/ui/components/field";
import { Input } from "@orz/ui/components/input";
import { useState } from "react";

const known = (login: string) => login in INBOX_PEOPLE && login !== INBOX_ME;

export function CheckWhileTyping() {
  const [to, setTo] = useState("ali");
  const wrong = to !== "" && !known(to.trim());
  return (
    <div className="grid gap-3">
      <Field label="To" error={wrong && `No one here is called ${to}.`}>
        <Input
          autoComplete="off"
          value={to}
          onChange={(event) => setTo(event.target.value)}
        />
      </Field>
      <Button disabled={!known(to.trim())} className="justify-self-end">
        Send
      </Button>
    </div>
  );
}

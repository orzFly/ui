import { PROFILE } from "@orz/fixtures/account.ts";
import { Field } from "@orz/ui/components/field";
import { Input } from "@orz/ui/components/input";

export function InlineFieldError() {
  return (
    <Field
      label="Email"
      error={`Enter an email address, like ${PROFILE.email}.`}
    >
      <Input type="email" defaultValue="alice@example" />
    </Field>
  );
}

import { Field } from "@orz/ui/components/field";
import { Input } from "@orz/ui/components/input";

export function LabelAboveField() {
  return (
    <Field label="Email">
      <Input
        type="email"
        autoComplete="email"
        placeholder="alice@example.com"
      />
    </Field>
  );
}

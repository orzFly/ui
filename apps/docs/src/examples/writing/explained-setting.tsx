import { Field } from "@orz/ui/components/field";
import { Switch } from "@orz/ui/components/switch";

export function ExplainedSetting() {
  return (
    <Field
      purpose="setting"
      label="Format on save"
      info="Tidies indentation and trailing spaces each time a file is saved."
    >
      <Switch />
    </Field>
  );
}

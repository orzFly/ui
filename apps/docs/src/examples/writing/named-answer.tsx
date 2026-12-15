import { Button } from "@orz/ui/components/button";
import { Window, WindowTitleBar } from "@orz/ui/components/window";

export function NamedAnswer() {
  return (
    <Window className="grid">
      <WindowTitleBar className="flex items-center px-3 py-1.5">
        <p className="font-medium text-ui">Revoke the token for ci-runner?</p>
      </WindowTitleBar>
      <div className="flex justify-end gap-2 p-3">
        <Button variant="outline">Cancel</Button>
        <Button variant="destructive">Revoke</Button>
      </div>
    </Window>
  );
}

import { Button } from "@orz/ui/components/button";
import { Window, WindowTitleBar } from "@orz/ui/components/window";

export function NamedConfirmActions() {
  return (
    <Window className="grid">
      <WindowTitleBar className="flex items-center px-3 py-1.5">
        <p className="font-medium text-ui">Delete 3 conversations forever?</p>
      </WindowTitleBar>
      <div className="grid gap-2 p-3">
        <p className="text-muted-foreground text-ui">
          They cannot be restored. To keep them, move them back to the inbox
          instead.
        </p>
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button variant="outline">Cancel</Button>
          <Button variant="destructive">Delete 3 conversations</Button>
        </div>
      </div>
    </Window>
  );
}

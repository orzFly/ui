import { InfoPopover } from "@orz/ui/components/info-popover";
import { Kbd } from "@orz/ui/components/kbd";
import { Label } from "@orz/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@orz/ui/components/radio-group";
import { Separator } from "@orz/ui/components/separator";
import { Switch } from "@orz/ui/components/switch";
import { useStyle } from "@orz/ui/theme";
import { useHydrated } from "./hydrated.tsx";
import { setShortcutsEnabled, useShortcutsEnabled } from "./shortcuts.ts";
import { type Sizes, setSizes, useSizes } from "./site-sizes.ts";

/**
 * The Settings page's style picker; nothing while the site offers one style.
 * The styles are the browser store's, so the prerendered page has none.
 */
export function StyleSetting() {
  const { committed, styles, setStyle } = useStyle();
  const hydrated = useHydrated();
  if (!hydrated || styles.length < 2) return null;
  return (
    <>
      <div className="grid gap-3 py-3">
        <div className="flex items-center gap-1">
          <Label id="settings-style">Style</Label>
          <InfoPopover label="About style">
            How every part of the site is drawn: its corners, edges, type and
            spacing. Each style has its own themes, in the top bar's menu.
          </InfoPopover>
        </div>
        <RadioGroup
          aria-labelledby="settings-style"
          value={committed}
          onValueChange={setStyle}
        >
          {styles.map(({ id, label }) => (
            <div key={id} className="flex items-center gap-2">
              <RadioGroupItem value={id} id={`settings-style-${id}`} />
              <Label htmlFor={`settings-style-${id}`}>{label}</Label>
            </div>
          ))}
        </RadioGroup>
      </div>
      <Separator purpose="row" className="mb-5" />
    </>
  );
}

const SIZES: readonly { id: Sizes; label: string }[] = [
  { id: "auto", label: "Auto" },
  { id: "pointer", label: "Pointer" },
  { id: "touch", label: "Touch" },
];

/** The Settings page's pick of the pointer the site sizes its controls for. */
export function SizesSetting() {
  const sizes = useSizes();
  return (
    <>
      <div className="grid gap-3 py-3">
        <div className="flex items-center gap-1">
          <Label id="settings-sizes">Sizes</Label>
          <InfoPopover label="About sizes">
            How big the site draws its controls. Auto follows your device: a
            mouse or trackpad gets the compact sizes, a finger the room it
            needs. An example's own Pointer and Touch still apply to it.
          </InfoPopover>
        </div>
        <RadioGroup
          aria-labelledby="settings-sizes"
          value={sizes}
          onValueChange={(value) => setSizes(value as Sizes)}
        >
          {SIZES.map(({ id, label }) => (
            <div key={id} className="flex items-center gap-2">
              <RadioGroupItem value={id} id={`settings-sizes-${id}`} />
              <Label htmlFor={`settings-sizes-${id}`}>{label}</Label>
            </div>
          ))}
        </RadioGroup>
      </div>
      <Separator purpose="row" className="mb-5" />
    </>
  );
}

/** The Settings page's switch for the site's single-key shortcuts. */
export function CharacterKeysSetting() {
  const enabled = useShortcutsEnabled();
  return (
    <>
      <div className="flex items-center justify-between gap-4 py-3">
        <div className="flex items-center gap-1">
          <Label htmlFor="settings-character-keys">Character keys</Label>
          <InfoPopover label="About character keys">
            Press <Kbd>/</Kbd> to search the docs, and single keys such as{" "}
            <Kbd>E</Kbd> to archive in the Mail demo. Turn them off if keys you
            did not mean to press — from speech input, say — keep acting.{" "}
            <Kbd>⌘K</Kbd> or <Kbd>Ctrl K</Kbd> opens the search either way.
          </InfoPopover>
        </div>
        <Switch
          id="settings-character-keys"
          checked={enabled}
          onCheckedChange={setShortcutsEnabled}
        />
      </div>
      <Separator purpose="row" className="mb-5" />
    </>
  );
}

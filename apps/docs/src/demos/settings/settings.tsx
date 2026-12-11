import {
  PROFILE,
  type Profile,
  sameProfile,
  TOKENS,
} from "@orz/fixtures/account.ts";
import { Button } from "@orz/ui/components/button";
import { InfoPopover } from "@orz/ui/components/info-popover";
import {
  NavList,
  NavListFrame,
  NavListItem,
  NavListLink,
} from "@orz/ui/components/nav-list";
import { Pane } from "@orz/ui/components/pane";
import { UnsavedChangesDialog } from "@orz/ui/components/unsaved-changes-dialog";
import { MD_UP, useMediaQuery } from "@orz/ui/hooks/use-media-query";
import { isPlainClick } from "@orz/ui/lib/link";
import { cn } from "@orz/ui/lib/utils";
import {
  BellIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  KeyRoundIcon,
  type LucideIcon,
  PaletteIcon,
  SquarePenIcon,
  UserIcon,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { ClientOnly } from "../../hydrated.tsx";
import { hrefOf } from "../../routes.ts";
import { setHash, useHash } from "../demo-state.ts";
import {
  AppearanceSection,
  EditorSection,
  NotificationsSection,
  PREFERENCES,
  type Preferences,
  ProfileSection,
  TokensSection,
} from "./sections.tsx";

// The list of sections, for the phone's Back. Absolute, so a prerendered link carries the base.
const LIST = hrefOf("/demos/settings/", import.meta.env.BASE_URL);

type SectionId =
  | "editor"
  | "notifications"
  | "appearance"
  | "profile"
  | "tokens";

const SECTIONS: {
  id: SectionId;
  title: string;
  /** What the section is for, behind an (i) after its title, where the title alone does not say. */
  info?: string;
  Icon: LucideIcon;
}[] = [
  {
    id: "editor",
    title: "Editor",
    Icon: SquarePenIcon,
  },
  {
    id: "notifications",
    title: "Notifications",
    Icon: BellIcon,
  },
  {
    id: "appearance",
    title: "Appearance",
    Icon: PaletteIcon,
  },
  {
    id: "profile",
    title: "Profile",
    Icon: UserIcon,
  },
  {
    id: "tokens",
    title: "Access tokens",
    info: "Tokens that scripts and bots sign in with.",
    Icon: KeyRoundIcon,
  },
];

/**
 * Where the screen is. On a phone `open` says whether a section is pushed over the list of
 * sections; a wide screen shows both and ignores it.
 */
interface View {
  section: SectionId;
  open: boolean;
}

/** Marks the history entry `show` pushed for a section, so the in-page Back can step back over it. */
interface Pushed {
  settingsSection: true;
}

/**
 * Show `next`, kept in the URL as `#<section>`: none is the list. From the list a section pushes an
 * entry, which Back pops; from another section it replaces the entry, so Back never walks through
 * every section looked at.
 */
function show(next: View) {
  const pushed = (history.state as Partial<Pushed> | null)?.settingsSection;
  if (!next.open) {
    if (pushed) history.back();
    else setHash("", { push: false });
  } else if (location.hash === "") {
    setHash(next.section, {
      push: true,
      state: { settingsSection: true } satisfies Pushed,
    });
  } else {
    setHash(next.section, { push: false, state: history.state });
  }
}

/** Hands `children` whether the screen is wide enough to show the list beside its section. */
function Wide({ children }: { children: (wide: boolean) => ReactNode }) {
  return children(useMediaQuery(MD_UP));
}

/**
 * A settings screen as an app would write one: Switches that apply as they flip, a profile form
 * that saves and guards its unsaved edits, the user's theme, and a destructive step that asks
 * first. A sidebar beside the section on a wide screen; on a phone, a list that pushes each
 * section, as the phone's own settings do.
 */
export function Settings() {
  const hash = useHash();
  const shown = SECTIONS.find(({ id }) => id === hash);
  const view: View = { section: shown?.id ?? "editor", open: !!shown };
  const [prefs, setPrefs] = useState(PREFERENCES);
  const [saved, setSaved] = useState(PROFILE);
  const [draft, setDraft] = useState(PROFILE);
  const [tokens, setTokens] = useState(TOKENS);
  // Bumped on a discard, so the form forgets an error it showed for the edits it lost.
  const [revision, setRevision] = useState(0);
  const [leavingTo, setLeavingTo] = useState<View | null>(null);
  const dirty = !sameProfile(draft, saved);

  useEffect(() => {
    if (!dirty) return;
    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener("beforeunload", onUnload);
    return () => removeEventListener("beforeunload", onUnload);
  }, [dirty]);

  const go = (next: View) => {
    const staying = next.section === "profile" && next.open;
    if (dirty && view.section === "profile" && !staying) setLeavingTo(next);
    else show(next);
  };

  const current = SECTIONS.find(({ id }) => id === view.section) ?? SECTIONS[0];
  const onPrefs = (next: Partial<Preferences>) =>
    setPrefs((was) => ({ ...was, ...next }));
  // A phone's list stands alone, with no section on screen to mark, until one is pushed over it.
  const sections = (wide: boolean) => (
    <NavList>
      {SECTIONS.map(({ id, title, Icon }) => (
        <NavListItem key={id}>
          <NavListLink
            href={`#${id}`}
            current={id === view.section && (view.open || wide)}
            onClick={(event) => {
              if (!isPlainClick(event)) return;
              event.preventDefault();
              go({ section: id, open: true });
            }}
          >
            <Icon />
            {title}
            <ChevronRightIcon className="ml-auto md:hidden" />
          </NavListLink>
        </NavListItem>
      ))}
    </NavList>
  );

  return (
    <Pane
      purpose="app"
      className="h-full overflow-y-auto md:grid md:grid-cols-[14rem_1fr] md:overflow-hidden"
    >
      <Pane
        purpose="sidebar"
        edge={{ md: "end" }}
        className={cn(
          "flex flex-col p-2 max-md:min-h-full md:min-h-0 md:p-3",
          view.open && "max-md:hidden",
        )}
      >
        <NavListFrame className="flex min-h-0 flex-1 flex-col">
          <nav aria-label="Settings" className="min-h-0 flex-1 overflow-y-auto">
            {/* The server cannot ask the width, so it draws the wide screen's list. */}
            <ClientOnly fallback={sections(true)}>
              <Wide>{sections}</Wide>
            </ClientOnly>
          </nav>
        </NavListFrame>
      </Pane>
      <Pane purpose="panel" asChild>
        <section
          aria-labelledby="settings-section-title"
          className={cn(
            "min-w-0 p-4 md:overflow-y-auto md:p-6",
            !view.open && "max-md:hidden",
          )}
        >
          <Button variant="ghost" className="-ml-2 mb-2 md:hidden" asChild>
            <a
              href={LIST}
              onClick={(event) => {
                if (!isPlainClick(event)) return;
                event.preventDefault();
                go({ section: view.section, open: false });
              }}
            >
              <ChevronLeftIcon />
              Settings
            </a>
          </Button>
          <div className="flex items-center gap-1">
            <h2
              id="settings-section-title"
              className="font-semibold text-heading-3 leading-snug"
            >
              {current.title}
            </h2>
            {current.info && (
              <InfoPopover label={`About ${current.title.toLowerCase()}`}>
                {current.info}
              </InfoPopover>
            )}
          </div>
          <div className="mt-2 max-w-2xl">
            {view.section === "editor" && (
              <EditorSection prefs={prefs} onChange={onPrefs} />
            )}
            {view.section === "notifications" && (
              <NotificationsSection prefs={prefs} onChange={onPrefs} />
            )}
            {view.section === "appearance" && <AppearanceSection />}
            {view.section === "profile" && (
              <ProfileSection
                key={revision}
                saved={saved}
                draft={draft}
                onDraft={(next) => setDraft((was) => ({ ...was, ...next }))}
                onSave={(profile: Profile) => {
                  setSaved(profile);
                  setDraft(profile);
                }}
              />
            )}
            {view.section === "tokens" && (
              <TokensSection
                tokens={tokens}
                onRevoke={(token) =>
                  setTokens((list) => list.filter((each) => each !== token))
                }
              />
            )}
          </div>
        </section>
      </Pane>
      <UnsavedChangesDialog
        open={leavingTo !== null}
        onStay={() => setLeavingTo(null)}
        onProceed={() => {
          setDraft(saved);
          setRevision((count) => count + 1);
          if (leavingTo) show(leavingTo);
          setLeavingTo(null);
        }}
      />
    </Pane>
  );
}

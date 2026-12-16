import { NOW, PEOPLE, WORKSPACES } from "@orz/fixtures/workspace.ts";
import { Pane, PaneGroup } from "@orz/ui/components/pane";
import { TimestampProvider } from "@orz/ui/components/timestamp";
import {
  Fragment,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { toast } from "sonner";
import { useHash } from "../demo-state.ts";
import { WorkspaceMark } from "../workspace-mark.tsx";
import { LOCKED_FOR_MS, MAX_ATTEMPTS } from "./rules.ts";
import {
  AnotherAccountStep,
  advance,
  CheckEmailStep,
  CreateAccountStep,
  ForgotPasswordStep,
  NewPasswordStep,
  RememberedStep,
  SignedInStep,
  SsoStep,
  type Step,
  TwoStepStep,
  takeMove,
} from "./steps.tsx";

const WORKSPACE = WORKSPACES[0];

const TITLES: Record<Step, string> = {
  "": `Sign in to ${WORKSPACE.name}`,
  "another-account": `Sign in to ${WORKSPACE.name}`,
  "create-account": `Join ${WORKSPACE.name}`,
  "forgot-password": "Reset your password",
  "check-email": "Check your email",
  "new-password": "Choose a new password",
  sso: "Sign in with SSO",
  "two-step": "Two-step sign-in",
  "signed-in": "Signed in",
};

const STEPS = Object.keys(TITLES) as Step[];
const isStep = (hash: string): hash is Step =>
  (STEPS as string[]).includes(hash);

function subscribeSearch(onChange: () => void) {
  addEventListener("popstate", onChange);
  return () => removeEventListener("popstate", onChange);
}

/** Whether the page was reached by signing out, which the remembered account's line says. */
function useSignedOut() {
  const search = useSyncExternalStore(
    subscribeSearch,
    () => location.search,
    () => "",
  );
  return new URLSearchParams(search).get("from") === "sign-out";
}

/**
 * A sign-in page and the steps around it, one module on the ground: the remembered account, the
 * whole form, an account made, a password reset by a code in the mail, and a second step. Each
 * step is a place in the hash, so Back steps through them.
 */
export function SignIn() {
  const hash = useHash();
  const step: Step = isStep(hash) ? hash : "";
  const signedOut = useSignedOut();
  const [attempts, setAttempts] = useState(0);
  /** Where a code from the mail leads: a reset password or a new account. */
  const [flow, setFlow] = useState<"reset" | "create">("reset");
  const [email, setEmail] = useState(PEOPLE.alice.email);
  const [account, setAccount] = useState(PEOPLE.alice.login);
  const lockedUntil =
    attempts >= MAX_ATTEMPTS ? new Date(NOW.getTime() + LOCKED_FOR_MS) : null;
  const titleId = useId();
  const panel = useRef<HTMLElement>(null);

  // A step the reader moves to takes the focus to its first field, or to its title where it has
  // none; the step the page opens on leaves the focus where the reader is.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs as the step changes, which it reads from the DOM
  useEffect(() => {
    if (!takeMove()) return;
    const target =
      panel.current?.querySelector<HTMLElement>(
        "input:not([hidden]):not([type=hidden])",
      ) ?? panel.current?.querySelector<HTMLElement>("h2");
    target?.focus();
  }, [step]);

  const password = {
    lockedUntil,
    onWrongPassword: () => {
      setAttempts(attempts + 1);
      return attempts + 1 >= MAX_ATTEMPTS;
    },
    onRightPassword: (who: string) => {
      setAttempts(0);
      setAccount(who);
      advance("two-step");
    },
  };

  let body: ReactNode;
  switch (step) {
    case "":
      body = <RememberedStep {...password} signedOut={signedOut} />;
      break;
    case "another-account":
      body = <AnotherAccountStep {...password} />;
      break;
    case "create-account":
      body = (
        <CreateAccountStep
          onCreated={(name, address) => {
            setFlow("create");
            setEmail(address);
            setAccount(name);
            advance("check-email");
          }}
        />
      );
      break;
    case "forgot-password":
      body = (
        <ForgotPasswordStep
          onSent={(address) => {
            setFlow("reset");
            setEmail(address);
            advance("check-email");
          }}
        />
      );
      break;
    case "check-email":
      body = (
        <CheckEmailStep
          email={email}
          back={flow === "create" ? "create-account" : "forgot-password"}
          onCode={() =>
            advance(flow === "create" ? "signed-in" : "new-password")
          }
        />
      );
      break;
    case "new-password":
      body = (
        <NewPasswordStep
          onSaved={() => {
            setAttempts(0);
            advance("");
            toast("Password changed");
          }}
        />
      );
      break;
    case "sso":
      body = <SsoStep />;
      break;
    case "two-step":
      body = <TwoStepStep onCode={() => advance("signed-in")} />;
      break;
    case "signed-in":
      body = <SignedInStep account={account} />;
      break;
  }
  const title = step === "signed-in" ? `Signed in as ${account}` : TITLES[step];

  return (
    <TimestampProvider now={NOW}>
      {/* The module stands a fixed way down the box, so a message that lengthens it never
          moves its top, and a short box scrolls it. */}
      <PaneGroup className="h-full overflow-y-auto text-ui md:flex md:flex-col md:items-center md:bg-background">
        <Pane asChild>
          <section
            ref={panel}
            aria-labelledby={titleId}
            className="grid min-h-full content-start gap-6 px-4 py-6 md:my-12 md:min-h-0 md:w-[26rem] md:shrink-0 md:rounded-surface md:border md:p-8 md:shadow-surface"
          >
            <header className="flex items-center gap-3">
              <WorkspaceMark name={WORKSPACE.name} size="lg" />
              <div className="grid min-w-0">
                <h2
                  id={titleId}
                  tabIndex={-1}
                  className="font-semibold text-heading-3 outline-none"
                >
                  {title}
                </h2>
                <span className="truncate text-muted-foreground">
                  {WORKSPACE.host}
                </span>
              </div>
            </header>
            {/* Each step mounts afresh, so a field typed into on one is empty on the next. */}
            <Fragment key={step}>{body}</Fragment>
          </section>
        </Pane>
      </PaneGroup>
    </TimestampProvider>
  );
}

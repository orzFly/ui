import { PEOPLE } from "@orz/fixtures/workspace.ts";
import { Avatar, AvatarFallback } from "@orz/ui/components/avatar";
import { Button } from "@orz/ui/components/button";
import { Checkbox } from "@orz/ui/components/checkbox";
import { FieldDescription, FieldError } from "@orz/ui/components/field";
import { Input } from "@orz/ui/components/input";
import { Label } from "@orz/ui/components/label";
import { PasswordInput } from "@orz/ui/components/password-input";
import { Separator } from "@orz/ui/components/separator";
import { TextLink } from "@orz/ui/components/text-link";
import { Timestamp } from "@orz/ui/components/timestamp";
import { isPlainClick } from "@orz/ui/lib/link";
import { FingerprintIcon, KeyRoundIcon } from "lucide-react";
import {
  type ChangeEvent,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { hrefOf } from "../../routes.ts";
import { setHash } from "../demo-state.ts";
import {
  checkPassword,
  emailProblem,
  isCode,
  isRecoveryCode,
  MIN_PASSWORD,
  newPasswordProblem,
  RESEND_AFTER_S,
} from "./rules.ts";

/** A step of the way in, kept in the address's hash; "" is the remembered account. */
export type Step =
  | ""
  | "another-account"
  | "create-account"
  | "forgot-password"
  | "check-email"
  | "new-password"
  | "sso"
  | "two-step"
  | "signed-in";

// Absolute, so a prerendered link carries the base.
const PAGE = hrefOf("/demos/sign-in/", import.meta.env.BASE_URL);
const ADMIN = hrefOf("/demos/admin/", import.meta.env.BASE_URL);

const HOST = "platform.app.example";
const NO_PASSKEY = `This browser has no passkey for ${HOST}.`;

// Set when the reader moves to a step, so the step they reach takes the focus; the step the page
// opens on, or is hydrated onto, does not.
let moved = false;

/** Whether the step on screen was reached by a move of the reader's; asks once. */
export function takeMove(): boolean {
  const was = moved;
  moved = false;
  return was;
}

/** Moves on to `next`: a link's plain click, or a step's form gone through. */
export function advance(next: Step) {
  moved = true;
  setHash(next, { push: true });
}

/** A link to a step: a plain click moves there in place, any other opens it as a link does. */
export function toStep(to: Step) {
  return {
    href: to === "" ? PAGE : `#${to}`,
    onClick: (event: MouseEvent<HTMLAnchorElement>) => {
      if (!isPlainClick(event)) return;
      event.preventDefault();
      advance(to);
    },
  };
}

/**
 * A field's value and the message under it. Once a message shows, each key checks again, so it
 * goes as soon as the value is right; a verdict from elsewhere (a wrong password) goes at the
 * first key. `hint` points the field at a `FieldDescription` under it too.
 */
function useField(
  check: (value: string) => string | undefined = () => undefined,
  { hint = false }: { hint?: boolean } = {},
) {
  const id = useId();
  const [value, setValue] = useState("");
  const [error, setError] = useState<ReactNode>();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return {
    id,
    hintId,
    errorId,
    value,
    error,
    setError,
    /** Checks the value as it stands; true when it passes. */
    validate() {
      const problem = check(value);
      setError(problem);
      return problem === undefined;
    },
    props: {
      id,
      value,
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        setValue(event.target.value);
        if (error !== undefined) setError(check(event.target.value));
      },
      "aria-invalid": error !== undefined,
      "aria-describedby":
        [hint && hintId, error !== undefined && errorId]
          .filter(Boolean)
          .join(" ") || undefined,
    },
  };
}

/**
 * Moves the focus to the first field marked wrong once a failed submit has drawn the marks: call
 * `failed()` after the checks that set them.
 */
function useFocusFirstInvalid() {
  const form = useRef<HTMLFormElement>(null);
  const [failures, setFailures] = useState(0);
  useEffect(() => {
    if (failures === 0) return;
    form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [failures]);
  return { form, failed: () => setFailures((count) => count + 1) };
}

const enterPassword = (password: string) =>
  checkPassword(password) === "empty" ? "Enter your password." : undefined;

function WrongPassword() {
  return (
    <>
      That password is not right. Try again, or{" "}
      <TextLink {...toStep("forgot-password")}>reset it</TextLink>.
    </>
  );
}

/** Why the form is held off, and until when: above its buttons, as the whole form's error. */
function LockedOut({ until }: { until: Date }) {
  return (
    <FieldError role="alert">
      Too many attempts. Try again at <Timestamp value={until} format="time" />.
    </FieldError>
  );
}

interface PasswordProps {
  /** Set while too many wrong passwords hold sign-in off. */
  lockedUntil: Date | null;
  /** Counts a wrong password; true when it was the last one allowed. */
  onWrongPassword: () => boolean;
  /** The account the right password was for. */
  onRightPassword: (account: string) => void;
}

/** The remembered account: who it is, and only the password or a passkey to go on. */
export function RememberedStep({
  signedOut,
  lockedUntil,
  onWrongPassword,
  onRightPassword,
}: PasswordProps & { signedOut: boolean }) {
  const alice = PEOPLE.alice;
  const password = useField(enterPassword);
  const [formError, setFormError] = useState<string>();
  const { form, failed } = useFocusFirstInvalid();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(undefined);
    if (!password.validate()) return failed();
    if (checkPassword(password.value) === "wrong") {
      // The attempt that locks sign-in is said above the buttons alone.
      if (!onWrongPassword()) password.setError(<WrongPassword />);
      return failed();
    }
    onRightPassword(alice.login);
  };
  return (
    <>
      <div className="flex items-center gap-3">
        <Avatar size="lg" aria-hidden>
          <AvatarFallback>
            {alice.login.slice(0, 1).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="grid min-w-0">
          <span className="font-medium">{alice.login}</span>
          <span className="truncate text-muted-foreground">{alice.email}</span>
          <span className="text-muted-foreground text-ui-sm">
            {signedOut
              ? "You signed out"
              : "Signed out after 14 days without a visit"}
          </span>
        </div>
      </div>
      <form ref={form} noValidate onSubmit={submit} className="grid gap-4">
        {/* The account the password is for, for the browser's password manager. */}
        <input
          type="email"
          name="username"
          autoComplete="username"
          value={alice.email}
          readOnly
          hidden
        />
        <div className="grid gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <Label htmlFor={password.id}>Password</Label>
            <TextLink {...toStep("forgot-password")} className="text-ui-sm">
              Forgot password?
            </TextLink>
          </div>
          <PasswordInput
            {...password.props}
            name="password"
            autoComplete="current-password"
          />
          {password.error && (
            <FieldError id={password.errorId}>{password.error}</FieldError>
          )}
        </div>
        {lockedUntil && <LockedOut until={lockedUntil} />}
        {formError && <FieldError role="alert">{formError}</FieldError>}
        <div className="grid gap-2">
          <Button type="submit" disabled={lockedUntil !== null}>
            Sign in
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setFormError(NO_PASSKEY)}
          >
            <FingerprintIcon />
            Use a passkey instead
          </Button>
        </div>
      </form>
      <TextLink {...toStep("another-account")} className="justify-self-center">
        Use another account
      </TextLink>
    </>
  );
}

/** The whole form: any account's email and password, or another way in. */
export function AnotherAccountStep({
  lockedUntil,
  onWrongPassword,
  onRightPassword,
}: PasswordProps) {
  const email = useField(emailProblem);
  const password = useField(enterPassword);
  const keepId = useId();
  const [formError, setFormError] = useState<string>();
  const { form, failed } = useFocusFirstInvalid();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(undefined);
    const emailOk = email.validate();
    const passwordOk = password.validate();
    if (!emailOk || !passwordOk) return failed();
    if (checkPassword(password.value) === "wrong") {
      if (!onWrongPassword()) password.setError(<WrongPassword />);
      return failed();
    }
    onRightPassword(email.value.trim());
  };
  return (
    <>
      <form ref={form} noValidate onSubmit={submit} className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor={email.id}>Email</Label>
          <Input
            {...email.props}
            type="email"
            name="username"
            autoComplete="username"
          />
          {email.error && (
            <FieldError id={email.errorId}>{email.error}</FieldError>
          )}
        </div>
        <div className="grid gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <Label htmlFor={password.id}>Password</Label>
            <TextLink {...toStep("forgot-password")} className="text-ui-sm">
              Forgot password?
            </TextLink>
          </div>
          <PasswordInput
            {...password.props}
            name="password"
            autoComplete="current-password"
          />
          {password.error && (
            <FieldError id={password.errorId}>{password.error}</FieldError>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id={keepId} name="keep" defaultChecked />
          <Label htmlFor={keepId} className="font-normal">
            Keep me signed in
          </Label>
        </div>
        {lockedUntil && <LockedOut until={lockedUntil} />}
        {formError && <FieldError role="alert">{formError}</FieldError>}
        <Button type="submit" disabled={lockedUntil !== null}>
          Sign in
        </Button>
      </form>
      <Separator label="or" />
      <div className="grid gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => setFormError(NO_PASSKEY)}
        >
          <FingerprintIcon />
          Sign in with a passkey
        </Button>
        <Button variant="outline" asChild>
          <a {...toStep("sso")}>
            <KeyRoundIcon />
            Sign in with SSO
          </a>
        </Button>
      </div>
      <TextLink {...toStep("create-account")} className="justify-self-center">
        Create an account
      </TextLink>
    </>
  );
}

export function CreateAccountStep({
  onCreated,
}: {
  onCreated: (name: string, email: string) => void;
}) {
  const name = useField((value) =>
    value.trim() === "" ? "Enter your name." : undefined,
  );
  const email = useField(emailProblem);
  const password = useField(newPasswordProblem, { hint: true });
  const { form, failed } = useFocusFirstInvalid();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const checks = [name.validate(), email.validate(), password.validate()];
    if (checks.includes(false)) return failed();
    onCreated(name.value.trim(), email.value.trim());
  };
  return (
    <>
      <form ref={form} noValidate onSubmit={submit} className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor={name.id}>Name</Label>
          <Input {...name.props} name="name" autoComplete="name" />
          {name.error && (
            <FieldError id={name.errorId}>{name.error}</FieldError>
          )}
        </div>
        <div className="grid gap-2">
          <Label htmlFor={email.id}>Email</Label>
          <Input
            {...email.props}
            type="email"
            name="email"
            autoComplete="email"
          />
          {email.error && (
            <FieldError id={email.errorId}>{email.error}</FieldError>
          )}
        </div>
        <div className="grid gap-2">
          <Label htmlFor={password.id}>Password</Label>
          <PasswordInput
            {...password.props}
            name="new-password"
            autoComplete="new-password"
          />
          <FieldDescription id={password.hintId}>
            At least {MIN_PASSWORD} characters.
          </FieldDescription>
          {password.error && (
            <FieldError id={password.errorId}>{password.error}</FieldError>
          )}
        </div>
        <Button type="submit">Create account</Button>
      </form>
      <TextLink {...toStep("another-account")} className="justify-self-center">
        Sign in instead
      </TextLink>
    </>
  );
}

export function ForgotPasswordStep({
  onSent,
}: {
  onSent: (email: string) => void;
}) {
  const email = useField(emailProblem);
  const { form, failed } = useFocusFirstInvalid();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!email.validate()) return failed();
    onSent(email.value.trim());
  };
  return (
    <>
      <form ref={form} noValidate onSubmit={submit} className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor={email.id}>Email</Label>
          <Input
            {...email.props}
            type="email"
            name="email"
            autoComplete="email"
          />
          {email.error && (
            <FieldError id={email.errorId}>{email.error}</FieldError>
          )}
        </div>
        <Button type="submit">Send code</Button>
      </form>
      <TextLink {...toStep("")} className="justify-self-center">
        Back to sign in
      </TextLink>
    </>
  );
}

const enterCode = (value: string) =>
  isCode(value) ? undefined : "Enter the 6 digits from the email.";

/** The code sent by mail; another may be sent once the wait is over. */
export function CheckEmailStep({
  email: address,
  back,
  onCode,
}: {
  email: string;
  /** The step the address was typed in. */
  back: Step;
  onCode: () => void;
}) {
  const code = useField(enterCode);
  const [wait, setWait] = useState(RESEND_AFTER_S);
  const { form, failed } = useFocusFirstInvalid();
  useEffect(() => {
    const timer = setInterval(
      () => setWait((left) => Math.max(0, left - 1)),
      1000,
    );
    return () => clearInterval(timer);
  }, []);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!code.validate()) return failed();
    onCode();
  };
  return (
    <>
      <p>
        We sent a code to <span className="font-medium">{address}</span>.
      </p>
      <form ref={form} noValidate onSubmit={submit} className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor={code.id}>Code</Label>
          <Input
            {...code.props}
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            className="tabular-nums"
          />
          {code.error && (
            <FieldError id={code.errorId}>{code.error}</FieldError>
          )}
        </div>
        <div className="grid gap-2">
          <Button type="submit">Continue</Button>
          <Button
            type="button"
            variant="outline"
            disabled={wait > 0}
            onClick={() => {
              setWait(RESEND_AFTER_S);
              toast(`Sent a new code to ${address}`);
            }}
          >
            {wait > 0 ? `Resend code in ${wait}s` : "Resend code"}
          </Button>
        </div>
      </form>
      <TextLink {...toStep(back)} className="justify-self-center">
        Use a different email
      </TextLink>
    </>
  );
}

export function NewPasswordStep({ onSaved }: { onSaved: () => void }) {
  const password = useField(newPasswordProblem, { hint: true });
  const confirm = useField((value) =>
    value === password.value ? undefined : "Type the same password again.",
  );
  const { form, failed } = useFocusFirstInvalid();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const checks = [password.validate(), confirm.validate()];
    if (checks.includes(false)) return failed();
    onSaved();
  };
  return (
    <form ref={form} noValidate onSubmit={submit} className="grid gap-4">
      <input
        type="email"
        name="username"
        autoComplete="username"
        value={PEOPLE.alice.email}
        readOnly
        hidden
      />
      <div className="grid gap-2">
        <Label htmlFor={password.id}>New password</Label>
        <PasswordInput
          {...password.props}
          name="new-password"
          autoComplete="new-password"
        />
        <FieldDescription id={password.hintId}>
          At least {MIN_PASSWORD} characters.
        </FieldDescription>
        {password.error && (
          <FieldError id={password.errorId}>{password.error}</FieldError>
        )}
      </div>
      <div className="grid gap-2">
        <Label htmlFor={confirm.id}>Confirm password</Label>
        <PasswordInput
          {...confirm.props}
          name="confirm-password"
          autoComplete="new-password"
        />
        {confirm.error && (
          <FieldError id={confirm.errorId}>{confirm.error}</FieldError>
        )}
      </div>
      <Button type="submit">Save password</Button>
    </form>
  );
}

/** Single sign-on, which this workspace has not set up for any domain. */
export function SsoStep() {
  const email = useField(emailProblem);
  const { form, failed } = useFocusFirstInvalid();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (email.validate()) {
      const domain = email.value.trim().split("@")[1];
      email.setError(
        <>
          {HOST} has no single sign-on for {domain}.{" "}
          <TextLink {...toStep("another-account")}>
            Sign in with a password
          </TextLink>{" "}
          instead.
        </>,
      );
    }
    failed();
  };
  return (
    <>
      <form ref={form} noValidate onSubmit={submit} className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor={email.id}>Work email</Label>
          <Input
            {...email.props}
            type="email"
            name="email"
            autoComplete="email"
          />
          {email.error && (
            <FieldError id={email.errorId}>{email.error}</FieldError>
          )}
        </div>
        <Button type="submit">Continue</Button>
      </form>
      {/* Once the message offers the password, the way out is said there alone. */}
      {email.error === undefined && (
        <TextLink
          {...toStep("another-account")}
          className="justify-self-center"
        >
          Sign in with a password
        </TextLink>
      )}
    </>
  );
}

/** The second step: a code from the authenticator app, or a recovery code without it. */
export function TwoStepStep({ onCode }: { onCode: () => void }) {
  const [recovery, setRecovery] = useState(false);
  const app = useField((value) =>
    isCode(value) ? undefined : "Enter the 6 digits your app shows.",
  );
  const backup = useField((value) =>
    isRecoveryCode(value)
      ? undefined
      : "Enter a recovery code, like 4f2k-9x7m.",
  );
  const field = recovery ? backup : app;
  const { form, failed } = useFocusFirstInvalid();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!field.validate()) return failed();
    onCode();
  };
  return (
    <form ref={form} noValidate onSubmit={submit} className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor={field.id}>
          {recovery ? "Recovery code" : "Code from your authenticator app"}
        </Label>
        {recovery ? (
          <Input
            {...backup.props}
            name="recovery-code"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        ) : (
          <Input
            {...app.props}
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            className="tabular-nums"
          />
        )}
        {field.error && (
          <FieldError id={field.errorId}>{field.error}</FieldError>
        )}
      </div>
      <div className="grid gap-2">
        <Button type="submit">Continue</Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => setRecovery(!recovery)}
        >
          {recovery
            ? "Use your authenticator app instead"
            : "Use a recovery code instead"}
        </Button>
      </div>
    </form>
  );
}

export function SignedInStep({ account }: { account: string }) {
  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-3">
        <Avatar size="lg" aria-hidden>
          <AvatarFallback>{account.slice(0, 1).toUpperCase()}</AvatarFallback>
        </Avatar>
        <span className="min-w-0 truncate font-medium">{account}</span>
      </div>
      <Button asChild>
        <a href={ADMIN}>Continue to Platform team</a>
      </Button>
    </div>
  );
}

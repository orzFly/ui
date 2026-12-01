/** Wrong passwords in a row before sign-in is held off for a while. */
export const MAX_ATTEMPTS = 3;

/** How long sign-in is held off once the attempts run out. */
export const LOCKED_FOR_MS = 15 * 60_000;

/** Seconds before another code may be sent to the same address. */
export const RESEND_AFTER_S = 30;

/** The shortest password the demo takes as right, and lets anyone choose. */
export const MIN_PASSWORD = 8;

/**
 * The demo's stand-in for the server's verdict: any password of `MIN_PASSWORD` characters or
 * more is right for any account, and a shorter one wrong.
 */
export function checkPassword(password: string): "empty" | "wrong" | "ok" {
  if (password === "") return "empty";
  return password.length < MIN_PASSWORD ? "wrong" : "ok";
}

/** Six digits, as a code from mail or an authenticator app; spaces between them are let pass. */
export const isCode = (text: string) => /^\d{6}$/.test(text.replace(/\s/g, ""));

/** Eight letters or digits, with a dash in the middle or not. */
export const isRecoveryCode = (text: string) =>
  /^[a-z0-9]{4}-?[a-z0-9]{4}$/i.test(text.trim());

export const isEmail = (text: string) => /^[^\s@]+@[^\s@]+$/.test(text.trim());

export function emailProblem(text: string): string | undefined {
  if (text.trim() === "") return "Enter your email address.";
  if (!isEmail(text)) return "Enter an email address, like alice@example.com.";
  return undefined;
}

export function newPasswordProblem(text: string): string | undefined {
  if (text === "") return "Choose a password.";
  if (text.length < MIN_PASSWORD) {
    return `Use at least ${MIN_PASSWORD} characters.`;
  }
  return undefined;
}

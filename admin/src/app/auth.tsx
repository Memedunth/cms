// What the sign-in screens share: the token of the URL fragment, the password rules the browser
// checks before it sends anything, and the mapping of the server's problems to the fields.

import { useEffect, useRef, useState } from "react";
import { AdminError, fieldProblems } from "../data/errors";
import { t, tMessage } from "../i18n";
import { AUTH_BUTTON, AuthCard } from "../ui/AuthCard";
import { Button } from "../ui/Button";
import { PasswordInput } from "../ui/TextInput";

/** The email of the sign-in form, which the reset form starts with, and back. */
let email = "";

export function rememberEmail(entered: string): void {
  email = entered;
}

export function enteredEmail(): string {
  return email;
}

/** The shortest password the server accepts. */
export const PASSWORD_MIN = 12;

/** The token of a reset or invitation link: the URL fragment without `#`, or `null`. */
export function fragmentToken(hash: string = window.location.hash): string | null {
  const token = hash.replace(/^#/, "").trim();
  return token === "" ? null : token;
}

/** The problem of a new password and its confirmation, checked in the browser. */
export interface PairErrors {
  password: string | null;
  confirm: string | null;
}

export function checkPair(password: string, confirm: string): PairErrors {
  if (Array.from(password).length < PASSWORD_MIN) {
    return { password: t("auth.passwordTooShort", { min: PASSWORD_MIN }), confirm: null };
  }
  if (password !== confirm) return { password: null, confirm: t("auth.passwordMismatch") };
  return { password: null, confirm: null };
}

/** The text of the server's problem on the field `path`, or `null`. */
export function problemOn(error: unknown, path: string): string | null {
  if (!(error instanceof AdminError) || error.kind !== "validation_failed") return null;
  const problem = fieldProblems(error).find((entry) => entry.path === path);
  return problem === undefined ? null : tMessage(problem.key, problem.args);
}

/** The two fields of a new password, with their errors. */
export function PasswordPair({
  labels,
  errors,
  onChange,
  autoFocus = false,
}: {
  labels: { password: string; confirm: string };
  errors: PairErrors;
  onChange: (password: string, confirm: string) => void;
  autoFocus?: boolean;
}) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  return (
    <>
      <PasswordInput
        label={labels.password}
        hint={t("auth.passwordTooShort", { min: PASSWORD_MIN })}
        name="new-password"
        autoComplete="new-password"
        autoFocus={autoFocus}
        value={password}
        error={errors.password}
        onChange={(event) => {
          setPassword(event.target.value);
          onChange(event.target.value, confirm);
        }}
      />
      <PasswordInput
        label={labels.confirm}
        name="confirm-password"
        autoComplete="new-password"
        value={confirm}
        error={errors.confirm}
        onChange={(event) => {
          setConfirm(event.target.value);
          onChange(password, event.target.value);
        }}
      />
    </>
  );
}

/**
 * The card of a link whose check failed: nobody knows yet whether it still works. It stays in place
 * while the check runs again.
 */
export function LinkNotChecked({ busy, onRetry }: { busy: boolean; onRetry: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const retried = useRef(false);

  // The browser takes the focus off a disabled button, so give it back when the retry fails.
  useEffect(() => {
    if (busy) retried.current = true;
    else if (retried.current) button.current?.focus();
  }, [busy]);

  return (
    <AuthCard
      title={t("auth.link.uncheckedTitle")}
      text={t("auth.link.unchecked")}
      textRole="alert"
    >
      <Button ref={button} variant="primary" busy={busy} className={AUTH_BUTTON} onClick={onRetry}>
        {t("common.tryAgain")}
      </Button>
    </AuthCard>
  );
}

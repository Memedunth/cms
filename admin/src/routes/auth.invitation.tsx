import { useEffect, useState, type SubmitEvent } from "react";
import { appName } from "../app/appName";
import {
  checkPair,
  fragmentToken,
  LinkNotChecked,
  PasswordPair,
  problemOn,
  type PairErrors,
} from "../app/auth";
import { signInTarget } from "../app/redirect";
import { useAdminRouter } from "../app/adminRouter";
import { useDocumentTitle } from "../app/title";
import { useData } from "../data/context";
import { AdminError } from "../data/errors";
import { t } from "../i18n";
import { AUTH_BUTTON, AuthCard } from "../ui/AuthCard";
import { Banner } from "../ui/Banner";
import { Button, buttonClass } from "../ui/Button";
import { Link } from "../ui/Link";

const NO_ERRORS: PairErrors = { password: null, confirm: null };

type State =
  | { kind: "checking" }
  | { kind: "retrying" }
  | { kind: "pending"; email: string }
  | { kind: "expired" }
  | { kind: "unchecked" };

/**
 * The view `auth.invitation`: set a password with the token of the URL fragment and sign in. An
 * expired and an unknown invitation read the same. Only an answered check says the invitation is
 * unusable: a check that fails says so, with "Try again"
 * (admin-architecture.md 11.1).
 */
export default function View() {
  const data = useData();
  const router = useAdminRouter();
  const screen = router.useScreen();
  const [token] = useState(() => fragmentToken());
  const [state, setState] = useState<State>(
    token === null ? { kind: "expired" } : { kind: "checking" },
  );
  const unchecked = state.kind === "unchecked" || state.kind === "retrying";
  const title =
    state.kind === "expired"
      ? t("auth.invite.expiredTitle")
      : unchecked
        ? t("auth.link.uncheckedTitle")
        : t("auth.invite.title", { app: appName() });
  useDocumentTitle(title);
  const [values, setValues] = useState({ password: "", confirm: "" });
  const [errors, setErrors] = useState<PairErrors>(NO_ERRORS);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  // The check runs on mount (`checking`) and again after "Try again" (`retrying`).
  const checking = state.kind === "checking" || state.kind === "retrying";
  useEffect(() => {
    if (token === null || !checking) return undefined;
    let active = true;
    data.session("invitation_check", { token }).then(
      (answer) => {
        if (!active) return;
        setState(
          answer.token_state === "pending" && answer.email !== undefined
            ? { kind: "pending", email: answer.email }
            : { kind: "expired" },
        );
      },
      () => {
        if (active) setState({ kind: "unchecked" });
      },
    );
    return () => {
      active = false;
    };
  }, [data, token, checking]);

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (busy || token === null) return;
    const checked = checkPair(values.password, values.confirm);
    setErrors(checked);
    if (checked.password !== null || checked.confirm !== null) return;
    setBusy(true);
    setFailed(false);
    try {
      await data.session("invitation_accept", { token, password: values.password });
      window.location.assign(signInTarget(screen.query["redirect"]));
    } catch (failure) {
      setBusy(false);
      if (failure instanceof AdminError && failure.kind === "conflict") {
        setState({ kind: "expired" });
        return;
      }
      const problem = problemOn(failure, "password");
      if (problem === null) setFailed(true);
      else setErrors({ password: problem, confirm: null });
    }
  };

  if (state.kind === "expired") {
    return (
      <AuthCard title={title} text={t("auth.invite.expired")} textRole="alert">
        <Link to="/admin/login" plain className={buttonClass("primary", AUTH_BUTTON)}>
          {t("auth.forgot.back")}
        </Link>
      </AuthCard>
    );
  }
  if (unchecked) {
    return (
      <LinkNotChecked
        busy={state.kind === "retrying"}
        onRetry={() => {
          setState({ kind: "retrying" });
        }}
      />
    );
  }
  return (
    <AuthCard
      title={title}
      {...(state.kind === "pending" ? { text: t("auth.invite.text", { email: state.email }) } : {})}
    >
      {state.kind === "pending" ? (
        <form
          className="flex flex-col gap-5 max-md:gap-4.5"
          onSubmit={(event) => void submit(event)}
        >
          {failed ? <Banner tone="danger" title={t("error.actionFailed")} /> : null}
          <PasswordPair
            autoFocus
            labels={{ password: t("auth.reset.newPassword"), confirm: t("auth.reset.confirm") }}
            errors={errors}
            onChange={(password, confirm) => {
              setValues({ password, confirm });
            }}
          />
          <Button type="submit" variant="primary" busy={busy} className={AUTH_BUTTON}>
            {t("auth.invite.submit")}
          </Button>
        </form>
      ) : (
        <div aria-busy="true" className="h-24" />
      )}
    </AuthCard>
  );
}

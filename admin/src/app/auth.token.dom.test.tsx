import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, expect, test } from "vitest";
import { createDataStub } from "../../tests/stubs/data";
import { FormProviders } from "../../tests/stubs/providers";
import { createRouterStub } from "../../tests/stubs/router";
import { AdminError } from "../data/errors";
import { setMessages, t } from "../i18n";
import english from "../i18n/locales/en.json";
import InvitationView from "../routes/auth.invitation";
import ResetView from "../routes/auth.reset";

beforeAll(() => {
  setMessages("en", english);
});

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
});

/** A check that rejects with `failure` twice and answers `answer` after that. */
function failingTwice(failure: AdminError, answer: unknown) {
  let calls = 0;
  return {
    calls: () => calls,
    check: async () => {
      calls += 1;
      const call = calls;
      // Two frames, in which the browser takes the focus off the disabled button.
      await new Promise((resolve) => requestAnimationFrame(resolve));
      await new Promise((resolve) => requestAnimationFrame(resolve));
      if (call <= 2) throw failure;
      return answer;
    },
  };
}

/** Presses "Try again" twice: the first retry fails and keeps the focus, the second answers. */
async function retryTwice() {
  const retry = screen.getByRole("button", { name: t("common.tryAgain") });
  retry.focus();
  await userEvent.keyboard("{Enter}");
  expect(retry.getAttribute("aria-busy")).toBe("true");
  expect(screen.getByText(t("auth.link.uncheckedTitle"))).toBeDefined();
  await waitFor(() => {
    expect(retry.getAttribute("aria-busy")).toBeNull();
    expect(document.activeElement).toBe(retry);
  });

  await userEvent.keyboard("{Enter}");
  const password = await screen.findByLabelText(t("auth.reset.newPassword"));
  expect(document.activeElement).toBe(password);
}

test("a rejected reset check says the link was not checked, not the invalid-link message; Try again checks again and keeps the focus", async () => {
  window.history.replaceState(null, "", "#reset-token");
  const stub = failingTwice(new AdminError("internal", 500, "boom"), { token_state: "pending" });
  render(
    <FormProviders
      data={createDataStub({ password_reset_check: stub.check })}
      router={createRouterStub({ screen: "auth.reset", view: "auth.reset" }).router}
    >
      <ResetView />
    </FormProviders>,
  );

  expect(await screen.findByText(t("auth.link.uncheckedTitle"))).toBeDefined();
  expect(screen.queryByText(t("auth.reset.invalid"))).toBeNull();
  expect(screen.queryByText(t("auth.reset.requestNew"))).toBeNull();

  await retryTwice();

  expect(screen.queryByText(t("auth.link.uncheckedTitle"))).toBeNull();
  expect(stub.calls()).toBe(3);
});

test("a rejected invitation check says the link was not checked, not the expired message; Try again checks again and keeps the focus", async () => {
  window.history.replaceState(null, "", "#invite-token");
  const stub = failingTwice(new AdminError("network", 0, "offline"), {
    token_state: "pending",
    email: "ivy@oxleaf.test",
  });
  render(
    <FormProviders
      data={createDataStub({ invitation_check: stub.check })}
      router={createRouterStub({ screen: "auth.invitation", view: "auth.invitation" }).router}
    >
      <InvitationView />
    </FormProviders>,
  );

  expect(await screen.findByText(t("auth.link.uncheckedTitle"))).toBeDefined();
  expect(screen.queryByText(t("auth.invite.expired"))).toBeNull();

  await retryTwice();

  expect(screen.getByText(t("auth.invite.text", { email: "ivy@oxleaf.test" }))).toBeDefined();
  expect(screen.queryByText(t("auth.link.uncheckedTitle"))).toBeNull();
  expect(stub.calls()).toBe(3);
});

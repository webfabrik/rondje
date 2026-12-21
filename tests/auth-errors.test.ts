import { test } from "node:test";
import assert from "node:assert/strict";
import { callbackFault, faultText, loginErrorText, resetErrorText } from "../src/lib/auth-errors.ts";

test("inlogfouten: verkeerd wachtwoord, te vaak, geblokkeerd, server onbereikbaar", () => {
  assert.match(loginErrorText({ code: "invalid_credentials", status: 400 }), /Controleer je e-mailadres en wachtwoord/);
  assert.match(loginErrorText({ code: "over_request_rate_limit", status: 429 }), /te vaak/);
  assert.match(loginErrorText({ code: "user_banned", status: 400 }), /geblokkeerd/);
  assert.match(loginErrorText({ name: "AuthRetryableFetchError", status: 0 }), /niet bereiken/);
  assert.match(loginErrorText({ status: 502 }), /niet bereiken/);
});

test("resetfouten verwijzen naar de beheerder als mailen niet kan", () => {
  assert.match(resetErrorText({ code: "email_address_not_authorized", status: 400 }), /beheerder/);
  assert.match(resetErrorText({ code: "over_email_send_rate_limit", status: 429 }), /te veel mails/);
  assert.match(resetErrorText({ status: 400 }), /Versturen mislukt/);
});

test("callbackFault: geen fout, Google-fouten en maillinks", () => {
  const f = (q: string) => callbackFault(new URLSearchParams(q));
  assert.equal(f("via=google&code=abc"), null);
  assert.equal(f("via=google&error=server_error&error_description=Database+error+saving+new+user"), "uitnodiging");
  assert.equal(f("via=google&error=access_denied"), "geannuleerd");
  assert.equal(f("via=google&error=access_denied&error_code=user_banned"), "geblokkeerd");
  assert.equal(f("via=google&error=server_error"), "google");
  assert.equal(f("error=access_denied&error_code=otp_expired"), "link");
});

test("faultText toont alleen bekende meldingen", () => {
  for (const x of ["link", "google", "geannuleerd", "uitnodiging", "geblokkeerd"]) assert.ok(faultText(x));
  assert.equal(faultText("<b>iets</b>"), null);
  assert.equal(faultText(undefined), null);
});

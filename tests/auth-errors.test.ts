import { test } from "node:test";
import assert from "node:assert/strict";
import { codeErrorText, loginErrorText, mailErrorText } from "../src/lib/auth-errors.ts";
import { cleanCode, needsSetup } from "../src/lib/account-setup.ts";

test("inlogfouten: verkeerd wachtwoord, te vaak, geblokkeerd, server onbereikbaar", () => {
  assert.match(loginErrorText({ code: "invalid_credentials", status: 400 }), /Controleer je e-mailadres en wachtwoord/);
  assert.match(loginErrorText({ code: "over_request_rate_limit", status: 429 }), /te vaak/);
  assert.match(loginErrorText({ code: "user_banned", status: 400 }), /geblokkeerd/);
  assert.match(loginErrorText({ name: "AuthRetryableFetchError", status: 0 }), /niet bereiken/);
});

test("inlogmail: een adres zonder uitnodiging verraadt niets, echte fouten wel", () => {
  assert.equal(mailErrorText({ status: 500, code: "unexpected_failure", message: "Database error saving new user" }), null);
  assert.equal(mailErrorText({ status: 422, code: "otp_disabled" }), null);
  assert.match(mailErrorText({ status: 500, code: "unexpected_failure", message: "Error sending magic link email" })!, /kon niet worden verstuurd/);
  assert.match(mailErrorText({ status: 400, code: "email_address_not_authorized" })!, /beheerder/);
  assert.match(mailErrorText({ status: 429, code: "over_email_send_rate_limit" })!, /wacht een minuut/);
});

test("code uit de mail", () => {
  assert.match(codeErrorText({ status: 403, code: "otp_expired" }), /klopt niet of is verlopen/);
  assert.equal(cleanCode(" 123 456 "), "123456");
  assert.equal(cleanCode("123-456"), "123456");
  assert.equal(cleanCode("12345"), null);
  assert.equal(cleanCode("abcdef"), null);
});

test("alleen een echt nieuw account gaat langs /welkom", () => {
  assert.equal(needsSetup({ metadata: {}, displayName: null, connections: 0 }), true);
  assert.equal(needsSetup({ metadata: { setup_done: true }, displayName: null, connections: 0 }), false);
  assert.equal(needsSetup({ metadata: null, displayName: "Test", connections: 0 }), false);
  assert.equal(needsSetup({ metadata: null, displayName: null, connections: 1 }), false);
});

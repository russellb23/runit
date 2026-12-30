import { fmtWhen } from "./format";
import type { IssuedPasscode } from "../types";

export const signInText = (i: IssuedPasscode) =>
  `Sign in to RelayOps\nOrganization: ${i.organization}\nE-mail: ${i.email}\nTemporary passcode: ${i.passcode}\nThe passcode works once and expires ${fmtWhen(i.expires_at)}. You will be asked to choose your own password.`;

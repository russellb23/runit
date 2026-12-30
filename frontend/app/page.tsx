"use client";

import { AppShell } from "./components/layout/AppShell";
import { CheckingScreen, ChooseNewPasswordScreen, SignInScreen } from "./components/auth/AuthScreens";
import { useRelayOps } from "./hooks/useRelayOps";

/** Entry point: load the model, show the right screen for the sign-in state, otherwise the console. */
export default function Home() {
  const m = useRelayOps();
  const { authReady, loginRequired, mustChange } = m;
  if (!authReady) return <CheckingScreen m={m} />;
  if (mustChange && !loginRequired) return <ChooseNewPasswordScreen m={m} />;
  if (loginRequired) return <SignInScreen m={m} />;
  return <AppShell m={m} />;
}

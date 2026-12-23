import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { SignInForm, SignInFormSkeleton } from "@/features/auth/sign-in-form";
import { SignInStage } from "@/features/auth/sign-in-stage";
import { isFeatureEnabled } from "@/lib/features/flags";
import { signInChannel, signInPauseReason } from "@/lib/auth/whatsapp-switch";
import { getRequestDictionary } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage() {
  const requestHeaders = await headers();
  const host = requestHeaders.get("host");
  const [copy, otpBoxes, channel] = await Promise.all([
    getRequestDictionary(),
    isFeatureEnabled("settings-signin-otp-boxes"),
    signInChannel(host, requestHeaders),
  ]);
  return (
    <SignInStage
      backLabel={copy.signIn.back}
      proofEyebrow={copy.onboarding.eyebrow}
      proof={copy.signIn.proof}
    >
      <Suspense fallback={<SignInFormSkeleton label={copy.signIn.loading} />}>
        <SignInForm otpBoxes={otpBoxes} channel={channel} pauseReason={signInPauseReason(channel)} />
      </Suspense>
    </SignInStage>
  );
}

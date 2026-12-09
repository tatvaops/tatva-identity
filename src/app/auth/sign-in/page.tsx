import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInForm, SignInFormSkeleton } from "@/features/auth/sign-in-form";
import { SignInStage } from "@/features/auth/sign-in-stage";
import { getRequestDictionary } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage() {
  const copy = await getRequestDictionary();
  return (
    <SignInStage backLabel={copy.signIn.back}>
      <Suspense fallback={<SignInFormSkeleton label={copy.signIn.loading} />}>
        <SignInForm />
      </Suspense>
    </SignInStage>
  );
}

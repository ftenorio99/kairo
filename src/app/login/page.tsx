import type { Metadata } from "next";

import { OfflineNotice } from "@/components/offline-notice";

import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Entrar · kairo",
};

export default function LoginPage() {
  return (
    <>
      <OfflineNotice />
      <main className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-sm space-y-6">
          <h1 className="text-center text-4xl font-extrabold tracking-[-0.025em]">
            kairo
          </h1>
          <LoginForm />
        </div>
      </main>
    </>
  );
}

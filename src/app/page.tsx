import { SignOutButton } from "@/components/sign-out-button";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      <header className="flex justify-end p-4">
        <SignOutButton />
      </header>
      <div className="flex flex-1 items-center justify-center">
        <h1 className="text-4xl font-semibold tracking-tight">kairo</h1>
      </div>
    </main>
  );
}

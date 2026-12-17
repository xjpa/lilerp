import { redirect } from "next/navigation";
import { currentUser } from "@/features/auth/session";
import { LoginForm } from "@/features/auth/auth-controls";

export default async function LoginPage() {
  if (await currentUser()) redirect("/");
  return <main className="standalone-message">
    <p className="eyebrow">LILERP · NARRA CONSTRUCTION</p>
    <h1>Sign in</h1>
    <LoginForm />
  </main>;
}

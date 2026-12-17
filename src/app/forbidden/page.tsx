import Link from "next/link";
import { requireUser } from "@/features/auth/session";

export default async function Forbidden() {
  await requireUser();
  return <main className="standalone-message">
    <h1>You don’t have access to this action</h1>
    <Link className="button button-primary" href="/">Back to projects</Link>
  </main>;
}

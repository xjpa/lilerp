import { requirePermission } from "@/features/auth/session";
import { listRecords } from "@/features/records/service";
import Link from "next/link";
import { Shell } from "@/components/shell";
import { ProjectForm } from "@/features/projects/project-form";

export default async function NewProject() {
  await requirePermission("createProject");
  const [customers, sites] = await Promise.all([listRecords("CUSTOMER"), listRecords("SITE")]);
  return <Shell><main className="page-content form-page"><Link href="/" className="back-link">← Back to projects</Link><div className="page-heading"><div><p className="eyebrow">BUILD YOUR COMPANY’S RECORDS</p><h1>New project</h1><p>Start with the job, the customer, and where the work happens.</p></div></div>{customers.length > 0 && sites.length > 0 ? <ProjectForm customers={customers} sites={sites} /> : <p>Create an active customer and site in <Link className="underline" href="/records">Shared records</Link> first.</p>}</main></Shell>;
}

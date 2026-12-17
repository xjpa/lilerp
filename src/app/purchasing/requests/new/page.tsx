import Link from "next/link";
import { Shell } from "@/components/shell";
import { requirePermission } from "@/features/auth/session";
import { RequestForm } from "@/features/purchasing/forms";
import { listProjects } from "@/features/projects/service";
import { listRecords } from "@/features/records/service";

export default async function NewMaterialRequest() {
  await requirePermission("manageRequests");
  const [projects, materials, codes] = await Promise.all([listProjects(), listRecords("MATERIAL"), listRecords("COST_CODE")]);
  const ready = projects.length > 0 && materials.length > 0 && codes.length > 0;
  return <Shell section="Purchasing"><main className="page-content form-page">
    <Link className="back-link" href="/purchasing">← Back to purchasing</Link>
    <h1>New material request</h1>
    {ready ? <RequestForm id={null} projects={projects.map(({ id, code, name }) => ({ id, code, name }))}
      materials={materials.map(({ id, code, name, unit }) => ({ id, code, name, unit }))}
      codes={codes.map(({ id, code, name }) => ({ id, code, name }))} />
      : <p>Create a project, an active material, and an active cost code before starting a request.</p>}
  </main></Shell>;
}

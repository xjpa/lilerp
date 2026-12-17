import Link from "next/link";
import { Shell } from "@/components/shell";
import { can } from "@/features/auth/permissions";
import { requireUser } from "@/features/auth/session";
import { listRequests } from "@/features/purchasing/requests";
import { purchasingStatusLabels } from "@/features/purchasing/schema";

export default async function PurchasingPage() {
  const user = await requireUser();
  const requests = await listRequests();
  return <Shell section="Purchasing"><main className="page-content">
    <div className="page-heading">
      <div><h1>Purchasing</h1><p>Track what each project needs to buy.</p></div>
      {can(user.role, "manageRequests") && <Link href="/purchasing/requests/new" className="button button-primary">New material request</Link>}
    </div>
    <section className="project-panel">
      <div className="panel-heading"><h2>Material requests</h2></div>
      {requests.length ? <div className="table-scroll"><table>
        <thead><tr><th>Request</th><th>Project</th><th>Status</th></tr></thead>
        <tbody>{requests.map(request => <tr key={request.id}>
          <td><Link className="project-title" href={`/purchasing/requests/${request.id}`}>{request.documentNumber}</Link></td>
          <td>{request.project.code} · {request.project.name}</td>
          <td>{purchasingStatusLabels[request.status]}</td>
        </tr>)}</tbody>
      </table></div> : <p className="panel-footer">No material requests yet.</p>}
    </section>
  </main></Shell>;
}

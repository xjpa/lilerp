import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import { requirePermission } from "@/features/auth/session";
import { listAuditEvents } from "@/features/history/service";
import { findProject } from "@/features/projects/service";

const dateTime = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila",
});

const labels: Record<string, string> = {
  CUSTOMER: "Customer", SUPPLIER: "Supplier", MATERIAL: "Material", SITE: "Site", COST_CODE: "Cost code",
  code: "Code", name: "Name", status: "Status", address: "Address", unit: "Base unit",
  from: "Previous status", to: "New status", previousAmount: "Previous amount", amount: "New amount",
  lineCount: "Lines", reason: "Review note", budgetWarnings: "Cost codes with budget warnings",
  currency: "Currency", customerId: "Customer ID", siteId: "Site ID",
};

export default async function History({ searchParams }: {
  searchParams: Promise<{ project?: string; before?: string; event?: string }>;
}) {
  await requirePermission("viewHistory");
  const query = await searchParams;
  const timestamp = new Date(query.before ?? "");
  const cursor = query.event && Number.isFinite(timestamp.getTime())
    ? { id: query.event, occurredAt: timestamp } : undefined;
  const [events, project] = await Promise.all([
    listAuditEvents(query.project, cursor),
    query.project ? findProject(query.project) : null,
  ]);
  if (query.project && !project) notFound();
  const last = events[49];
  const next = last && new URLSearchParams({
    ...(project && { project: project.id }), before: last.occurredAt.toISOString(), event: last.id,
  });

  return <Shell section="History"><main className="page-content">
    {project && <Link className="back-link" href={`/projects/${project.id}`}>← Back to project</Link>}
    <div className="page-heading"><div><h1>Activity history</h1><p>{project ? project.name : "Changes to company records and project budgets."}</p></div></div>
    <section className="project-panel">
      {events.length ? <div className="table-scroll"><table>
        <thead><tr><th>Time (Manila)</th><th>Changed by</th><th>Action</th><th>Record</th><th>Details</th></tr></thead>
        <tbody>{events.slice(0, 50).map(event => <tr key={event.id}>
          <td>{dateTime.format(event.occurredAt)}</td><td>{event.actor.name}</td><td>{event.action}</td>
          <td>{event.projectId ? <Link className="project-title" href={`/projects/${event.projectId}`}>{event.label}</Link> : event.label}
            <span className="site-address">{labels[event.entityType] ?? event.entityType}</span></td>
          <td><dl>{Object.entries(event.changes ?? {}).map(([key, value]) => <div key={key}>
            <dt className="inline font-semibold">{labels[key] ?? key} — </dt>
            <dd className="inline">{value == null ? "None" : String(value)}</dd>
          </div>)}</dl></td>
        </tr>)}</tbody>
      </table></div> : <p className="panel-footer">No recorded activity yet.</p>}
      {events.length > 50 && <div className="panel-footer"><Link className="button button-secondary" href={`/history?${next}`}>Older events</Link></div>}
    </section>
  </main></Shell>;
}

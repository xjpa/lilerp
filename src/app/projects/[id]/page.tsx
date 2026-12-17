import { requireUser } from "@/features/auth/session";
import { BudgetForm } from "@/features/records/budget-form";
import { listRecords } from "@/features/records/service";
import { can } from "@/features/auth/permissions";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import { StatusBadge } from "@/components/status-badge";
import { findProject } from "@/features/projects/service";

export const dynamic = "force-dynamic";

export default async function ProjectDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const project = await findProject(id);
  if (!project) notFound();
  const canManageBudget = can(user.role, "manageBudgets");
  const codes = canManageBudget ? await listRecords("COST_CODE") : [];
  const { created } = await searchParams;
  return <Shell><main className="page-content form-page"><Link href="/" className="back-link">← Back to projects</Link>{created === "1" && <div className="alert alert-success" role="status">Project created. This job now has a shared record in your company.</div>}
    <div className="page-heading"><div><p className="eyebrow">{project.code}</p><h1>{project.name}</h1><p>Project overview</p></div><StatusBadge status={project.status}/></div>
    <section className="detail-card"><h2>Project details</h2><dl className="detail-grid"><div><dt>Customer</dt><dd>{project.customer.name}</dd></div><div><dt>Project code</dt><dd>{project.code}</dd></div><div><dt>Document number</dt><dd>{project.documentNumber}</dd></div><div><dt>Site name</dt><dd>{project.site.name}</dd></div><div><dt>Site address</dt><dd>{project.site.address}</dd></div><div><dt>Created</dt><dd>{new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" }).format(project.createdAt)}</dd></div><div><dt>Currency</dt><dd>PHP · Philippine peso</dd></div><div className="detail-wide"><dt>Description</dt><dd className="description">{project.description || "No description added."}</dd></div></dl></section>
    <section className="detail-card mt-5"><h2>Budget by cost code</h2>
      {project.budgets.length ? <dl className="detail-grid">{project.budgets.map(line => <div key={line.costCodeId}>
        <dt>{line.costCode.code} · {line.costCode.name}{line.costCode.archivedAt && " (Archived)"}</dt>
        <dd>₱{line.amount.toFixed(2)}</dd>
      </div>)}</dl> : <p className="subtle mt-4">No budget lines yet.</p>}
      {canManageBudget && <BudgetForm projectId={id} codes={codes} />}
    </section>
    {can(user.role, "viewHistory") && <Link className="button button-secondary mt-5" href={`/history?project=${id}`}>View project history</Link>}
    <aside className="learning-card"><span className="learning-icon" aria-hidden="true">↗</span><div><p className="eyebrow">WHAT CONNECTS NEXT</p><h3>Give every transaction a home.</h3><p>In later milestones, this project will link to budgets, material orders, stock usage, labor costs, and customer invoices.</p></div></aside>
  </main></Shell>;
}

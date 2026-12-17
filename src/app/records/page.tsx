import Link from "next/link";
import { Shell } from "@/components/shell";
import { can } from "@/features/auth/permissions";
import { requireUser } from "@/features/auth/session";
import { addRecord, archiveMasterRecord } from "@/features/records/actions";
import { recordKind, recordKinds, recordTypes } from "@/features/records/schema";
import { listRecords } from "@/features/records/service";

export default async function RecordsPage({ searchParams }: {
  searchParams: Promise<{ kind?: string; error?: string }>;
}) {
  const user = await requireUser();
  const query = await searchParams;
  const kind = recordKind.safeParse(query.kind).data ?? "CUSTOMER";
  const { title, permission } = recordTypes[kind];
  const canManage = can(user.role, permission);
  const records = await listRecords(kind, true);

  return <Shell section="Shared records"><main className="page-content">
    <div className="page-heading"><div><h1>Shared records</h1><p>Manage the reference data used across projects.</p></div></div>
    <nav aria-label="Record types" className="mb-5 flex flex-wrap gap-2">
      {recordKinds.map(type => <Link key={type} href={`/records?kind=${type}`}
        aria-current={kind === type ? "page" : undefined}
        className={`button ${kind === type ? "button-primary" : "button-secondary"}`}>{recordTypes[type].title}</Link>)}
    </nav>
    <section className="project-panel">
      <div className="panel-heading"><h2>{title}</h2></div>
      {records.length ? <div className="table-scroll"><table>
        <thead><tr><th>Code</th><th>Name</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{records.map(record => <tr key={record.id}>
          <td>{record.code}</td><td>{record.name}{(record.address || record.unit) && <span className="site-address">{record.address || record.unit}</span>}</td>
          <td>{record.archivedAt ? "Archived" : "Active"}</td>
          <td>{canManage && !record.archivedAt && <form action={archiveMasterRecord}>
            <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={record.id} />
            <button className="button button-secondary" aria-label={`Archive ${record.name}`}>Archive</button>
          </form>}</td>
        </tr>)}</tbody>
      </table></div> : <p className="panel-footer">No records in this category.</p>}
    </section>
    {canManage && <form action={addRecord} className="form-card mt-5">
      <div className="form-section">
        <h2>Add record</h2>
        {query.error && <p role="alert" className="field-error">{query.error === "duplicate" ?
          "This code is already in use in this category." : "Check the required fields. Codes use letters, numbers, and hyphens."}</p>}
        <input type="hidden" name="kind" value={kind} />
        <div className="form-grid mt-4">
          <div className="field"><label htmlFor="code">Code</label><input id="code" name="code" required maxLength={24} /></div>
          <div className="field"><label htmlFor="name">Name</label><input id="name" name="name" required maxLength={120} /></div>
          {kind === "SITE" && <div className="field"><label htmlFor="address">Site address</label><input id="address" name="address" required maxLength={240} /></div>}
          {kind === "MATERIAL" && <div className="field"><label htmlFor="unit">Base unit</label><input id="unit" name="unit" required maxLength={24} placeholder="bag" /></div>}
        </div>
        <button className="button button-primary mt-4">Add record</button>
      </div>
    </form>}
  </main></Shell>;
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import { can } from "@/features/auth/permissions";
import { requireUser } from "@/features/auth/session";
import { reviewMaterialRequest, transitionMaterialRequest } from "@/features/purchasing/actions";
import { PurchaseForm, RequestForm, ReviewForm } from "@/features/purchasing/forms";
import { ordersForRequest, requestQuantities } from "@/features/purchasing/orders";
import { findRequest } from "@/features/purchasing/requests";
import { purchasingStatusLabels } from "@/features/purchasing/schema";
import { listRecords } from "@/features/records/service";

export default async function MaterialRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const request = await findRequest(id);
  if (!request) notFound();
  const orders = await ordersForRequest(id);
  const allocated = requestQuantities(orders);
  const canReview = request.status === "SUBMITTED" && can(user.role, "reviewPurchases") && user.id !== request.submitterId;
  const own = can(user.role, "manageRequests") && user.id === request.authorId;
  const editable = own && (request.status === "DRAFT" || request.status === "REJECTED");
  const [materials, codes] = editable
    ? await Promise.all([listRecords("MATERIAL"), listRecords("COST_CODE")])
    : [[], []];

  return <Shell section="Purchasing"><main className="page-content form-page">
    <Link className="back-link" href="/purchasing">← Back to purchasing</Link>
    <div className="page-heading">
      <div><h1>{request.documentNumber}</h1><p>{request.project.code} · {request.project.name}</p></div>
      <strong>{purchasingStatusLabels[request.status]}</strong>
    </div>
    <section className="project-panel">
      <div className="panel-heading"><div><h2>Material request</h2>
        <p>Created by {request.author.name}{request.submitter && ` · Submitted by ${request.submitter.name}`}</p>
        {request.reviewer && <p>Reviewed by {request.reviewer.name}{request.reviewNote && ` · ${request.reviewNote}`}</p>}
        {request.note && <p>{request.note}</p>}
      </div></div>
      <div className="table-scroll"><table>
        <thead><tr><th>Material</th><th>Cost code</th><th>Requested</th><th>Ordered</th><th>Awaiting approval</th><th>Available to order</th></tr></thead>
        <tbody>{request.lines.map(line => {
          const quantities = allocated.get(line.id);
          const ordered = quantities?.approved ?? line.quantity.minus(line.quantity);
          const pending = quantities?.submitted ?? ordered.minus(ordered);
          const remaining = line.quantity.minus(ordered).minus(pending);
          return <tr key={line.id}>
            <td>{line.material.name}</td><td>{line.costCode.code} · {line.costCode.name}</td>
            <td>{line.quantity.toString()} {line.unit}</td><td>{ordered.toString()}</td>
            <td>{pending.toString()}</td><td>{request.status === "APPROVED" ? remaining.toString() : "—"}</td>
          </tr>;
        })}</tbody>
      </table></div>
    </section>
    {editable && <details className="mt-5">
      <summary className="cursor-pointer font-semibold">Edit request</summary>
      <RequestForm id={id} note={request.note} projectId={request.projectId}
        projects={[{ id: request.projectId, ...request.project }]}
        materials={materials.map(({ id, code, name, unit }) => ({ id, code, name, unit }))}
        codes={codes.map(({ id, code, name }) => ({ id, code, name }))}
        initialLines={request.lines.map(line => ({
          materialId: line.materialId, costCodeId: line.costCodeId, quantity: line.quantity.toString(),
        }))} />
    </details>}
    {own && (editable || request.status === "SUBMITTED") && <PurchaseForm action={transitionMaterialRequest.bind(null, id)}>
      {editable && <button className="button button-primary" name="operation" value="submit">Submit for approval</button>}
      {request.status === "SUBMITTED" && <button className="button button-secondary" name="operation" value="withdraw">Withdraw to draft</button>}
    </PurchaseForm>}
    {canReview && <ReviewForm action={reviewMaterialRequest.bind(null, id)} />}
    {request.status === "SUBMITTED" && user.id === request.submitterId && <p className="mt-4 text-sm">Another user must review your submission.</p>}
    {request.status === "APPROVED" && <section className="detail-card mt-5">
      <h2>Purchase orders</h2>
      {orders.length > 0 ? <ul className="my-3 text-sm">{orders.map(order => <li key={order.id}>
        <Link className="underline" href={`/purchasing/orders/${order.id}`}>{order.documentNumber}</Link>
        {" · "}{purchasingStatusLabels[order.status]}
      </li>)}</ul> : <p className="my-3 text-sm">No orders for this request yet.</p>}
      {can(user.role, "manageOrders") && <Link className="button button-primary" href={`/purchasing/requests/${id}/order`}>Draft purchase order</Link>}
    </section>}
  </main></Shell>;
}

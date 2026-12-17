import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import { can } from "@/features/auth/permissions";
import { requireUser } from "@/features/auth/session";
import { transitionPurchaseOrder } from "@/features/purchasing/actions";
import { readCommitments } from "@/features/purchasing/commitments";
import { OrderForm, PurchaseForm, ReviewForm } from "@/features/purchasing/forms";
import { findOrder, lineAmount, orderAmount } from "@/features/purchasing/orders";
import { findRequest } from "@/features/purchasing/requests";
import { purchasingStatusLabels } from "@/features/purchasing/schema";
import { listRecords } from "@/features/records/service";

export default async function PurchaseOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const order = await findOrder(id);
  if (!order) notFound();
  const own = can(user.role, "manageOrders") && user.id === order.authorId;
  const editable = own &&
    (order.status === "DRAFT" || order.status === "REJECTED");
  const [request, suppliers] = editable
    ? await Promise.all([findRequest(order.requestId), listRecords("SUPPLIER")])
    : [null, []];
  const canReview = order.status === "SUBMITTED" && can(user.role, "reviewPurchases") && user.id !== order.submitterId;
  const forecast = order.status === "SUBMITTED" ? await readCommitments(order.request.projectId, id) : [];
  const warnings = forecast.filter(row => row.candidate.gt(0) && (row.budget === null || row.overBudget));
  const selected = new Map(order.lines.map(line => [line.requestLineId, line]));

  return <Shell section="Purchasing"><main className="page-content form-page">
    <Link className="back-link" href={`/purchasing/requests/${order.requestId}`}>← Back to {order.request.documentNumber}</Link>
    <div className="page-heading">
      <div><h1>{order.documentNumber}</h1><p>{order.request.project.code} · {order.request.project.name}</p></div>
      <strong>{purchasingStatusLabels[order.status]}</strong>
    </div>
    <section className="project-panel">
      <div className="panel-heading"><div><h2>Supplier: {order.supplier.name}</h2>
        <p>Created by {order.author.name}{order.submitter && ` · Submitted by ${order.submitter.name}`}</p>
        {order.reviewer && <p>Reviewed by {order.reviewer.name}{order.reviewNote && ` · ${order.reviewNote}`}</p>}
      </div></div>
      <div className="table-scroll"><table>
        <thead><tr><th>Material</th><th>Cost code</th><th>Quantity</th><th>Unit price</th><th>Amount</th></tr></thead>
        <tbody>{order.lines.map(line => <tr key={line.id}>
          <td>{line.requestLine.material.name}</td><td>{line.requestLine.costCode.code}</td>
          <td>{line.quantity.toString()} {line.requestLine.unit}</td><td>₱{line.unitPrice.toFixed(2)}</td>
          <td>₱{lineAmount(line).toFixed(2)}</td>
        </tr>)}</tbody>
      </table></div>
      <div className="panel-footer"><strong>Order total</strong><strong>₱{orderAmount(order.lines).toFixed(2)}</strong></div>
    </section>
    {editable && request && <details className="mt-5">
      <summary className="cursor-pointer font-semibold">Edit order</summary>
      <OrderForm requestId={order.requestId} orderId={id} supplierId={order.supplierId}
        suppliers={suppliers.map(({ id, code, name }) => ({ id, code, name }))}
        lines={request.lines.map(line => ({
          id: line.id, material: line.material.name, costCode: line.costCode.code,
          unit: line.unit, requested: line.quantity.toString(),
          quantity: selected.get(line.id)?.quantity.toString(),
          unitPrice: selected.get(line.id)?.unitPrice.toFixed(2),
        }))} />
    </details>}
    {warnings.length > 0 && <section aria-label="Budget warnings" className="mt-5 rounded border border-amber-300 bg-amber-50 p-4 text-sm">
      <h2>Budget warning</h2>
      <ul className="mt-2 list-disc pl-5">{warnings.map(row => <li key={row.costCodeId}>{row.code} · {row.name}
        {row.budget === null ? " has no budget set." : ` would reach ₱${row.projected.toFixed(2)} against a ₱${row.budget.toFixed(2)} budget.`}
      </li>)}</ul>
    </section>}
    {own && (editable || order.status === "SUBMITTED") && <PurchaseForm action={transitionPurchaseOrder.bind(null, id)}>
      {editable ? <button className="button button-primary" name="operation" value="submit">Submit for approval</button>
        : <button className="button button-secondary" name="operation" value="withdraw">Withdraw to draft</button>}
    </PurchaseForm>}
    {canReview && <ReviewForm action={transitionPurchaseOrder.bind(null, id)} />}
    {order.status === "SUBMITTED" && user.id === order.submitterId && <p className="mt-4 text-sm">Another user must review your submission.</p>}
  </main></Shell>;
}

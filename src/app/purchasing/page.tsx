import Link from "next/link";
import { Shell } from "@/components/shell";
import { can } from "@/features/auth/permissions";
import { requireUser } from "@/features/auth/session";
import { listOrders, orderAmount } from "@/features/purchasing/orders";
import { listRequests } from "@/features/purchasing/requests";
import { purchasingStatusLabels } from "@/features/purchasing/schema";

export default async function PurchasingPage() {
  const user = await requireUser();
  const [requests, orders] = await Promise.all([listRequests(), listOrders()]);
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
    <section className="project-panel mt-5">
      <div className="panel-heading"><h2>Purchase orders</h2></div>
      {orders.length ? <div className="table-scroll"><table>
        <thead><tr><th>Order</th><th>Request</th><th>Supplier</th><th>Total</th><th>Status</th></tr></thead>
        <tbody>{orders.map(order => <tr key={order.id}>
          <td><Link className="project-title" href={`/purchasing/orders/${order.id}`}>{order.documentNumber}</Link></td>
          <td><Link href={`/purchasing/requests/${order.requestId}`}>{order.request.documentNumber}</Link></td>
          <td>{order.supplier.name}</td><td>₱{orderAmount(order.lines).toFixed(2)}</td>
          <td>{purchasingStatusLabels[order.status]}</td>
        </tr>)}</tbody>
      </table></div> : <p className="panel-footer">No purchase orders yet.</p>}
    </section>
  </main></Shell>;
}

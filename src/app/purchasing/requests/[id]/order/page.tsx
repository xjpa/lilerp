import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import { requirePermission } from "@/features/auth/session";
import { OrderForm } from "@/features/purchasing/forms";
import { ordersForRequest, requestQuantities } from "@/features/purchasing/orders";
import { findRequest } from "@/features/purchasing/requests";
import { listRecords } from "@/features/records/service";

export default async function NewOrder({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("manageOrders");
  const { id } = await params;
  const [request, suppliers, orders] = await Promise.all([findRequest(id), listRecords("SUPPLIER"), ordersForRequest(id)]);
  if (!request) notFound();
  const allocated = requestQuantities(orders);

  return <Shell section="Purchasing"><main className="page-content form-page">
    <Link className="back-link" href={`/purchasing/requests/${id}`}>← Back to {request.documentNumber}</Link>
    <h1>Draft purchase order</h1>
    {request.status === "APPROVED" ? <OrderForm requestId={id} orderId={null}
      suppliers={suppliers.map(({ id, code, name }) => ({ id, code, name }))}
      lines={request.lines.map(line => ({
        id: line.id, material: line.material.name, costCode: line.costCode.code,
        unit: line.unit, requested: line.quantity.toString(),
        remaining: line.quantity.minus(allocated.get(line.id)?.approved ?? 0)
          .minus(allocated.get(line.id)?.submitted ?? 0).toString(),
      }))} /> : <p>Purchase orders require an approved material request.</p>}
  </main></Shell>;
}

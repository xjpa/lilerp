"use client";

import { startTransition, useActionState, useState, type ReactNode } from "react";
import { saveMaterialRequest, savePurchaseOrder } from "./actions";
import type { PurchaseFormResult } from "./schema";

type PurchasingAction = (state: PurchaseFormResult, form: FormData) => Promise<PurchaseFormResult>;
export function PurchaseForm({ action, children }: {
  action: PurchasingAction;
  children: ReactNode;
}) {
  const [state, submit, pending] = useActionState(action, {});
  return <form method="post" action={submit} className="form-card mt-4" onSubmit={event => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const form = new FormData(event.currentTarget, submitter);
    startTransition(() => submit(form));
  }}>
    <fieldset disabled={pending} className="form-section">
      {state.error && <p className="field-error mb-4" role="alert">{state.error}</p>}
      {children}
    </fieldset>
  </form>;
}

type Option = { id: string; code: string; name: string };
type Line = { materialId: string; costCodeId: string; quantity: string };

export function RequestForm({ id, projectId, note = "", initialLines, projects, materials, codes }: {
  id: string | null;
  projectId?: string;
  note?: string;
  initialLines?: Line[];
  projects: Option[];
  materials: Array<Option & { unit: string | null }>;
  codes: Option[];
}) {
  const blank = { materialId: "", costCodeId: "", quantity: "" };
  const [lines, setLines] = useState(() => (initialLines ?? [blank]).map((line, key) => ({ line, key })));
  const [nextKey, setNextKey] = useState(lines.length);
  return <PurchaseForm action={saveMaterialRequest.bind(null, id)}>
    <div className="field"><label htmlFor="projectId">Project</label>
      <select id="projectId" name="projectId" defaultValue={projectId ?? ""} required>
        <option value="">Choose a project</option>
        {projects.map(project => <option key={project.id} value={project.id}>{project.code} · {project.name}</option>)}
      </select>
    </div>
    <div className="field"><label htmlFor="note">Request note</label>
      <textarea id="note" name="note" rows={2} defaultValue={note} maxLength={1000} />
    </div>
    {lines.map(({ line, key }, i) => <fieldset className="mt-4 border-t border-slate-200 pt-3" key={key}>
      <legend className="text-sm font-semibold">Material line {i + 1}</legend>
      <div className="grid gap-3 md:grid-cols-3">
        <div className="field"><label htmlFor={`material-${key}`}>Material</label>
          <select id={`material-${key}`} name="materialId" defaultValue={line.materialId} required>
            <option value="">Choose material</option>
            {materials.map(material => <option key={material.id} value={material.id}>{material.name} ({material.unit})</option>)}
          </select>
        </div>
        <div className="field"><label htmlFor={`cost-${key}`}>Cost code</label>
          <select id={`cost-${key}`} name="costCodeId" defaultValue={line.costCodeId} required>
            <option value="">Choose cost code</option>
            {codes.map(code => <option key={code.id} value={code.id}>{code.code} · {code.name}</option>)}
          </select>
        </div>
        <div className="field"><label htmlFor={`qty-${key}`}>Quantity</label>
          <input id={`qty-${key}`} name="quantity" inputMode="decimal" defaultValue={line.quantity} required />
        </div>
      </div>
      {lines.length > 1 && <button className="button button-secondary" type="button" onClick={() => setLines(lines.filter(item => item.key !== key))}>Remove line {i + 1}</button>}
    </fieldset>)}
    <div className="mt-4 flex flex-wrap gap-3">
      {lines.length < 50 && <button type="button" className="button button-secondary" onClick={() => {
        setLines([...lines, { line: blank, key: nextKey }]);
        setNextKey(nextKey + 1);
      }}>Add material line</button>}
      <button className="button button-primary">Save {id ? "changes" : "draft"}</button>
    </div>
  </PurchaseForm>;
}


export function OrderForm({ requestId, orderId, supplierId, suppliers, lines }: {
  requestId: string;
  orderId: string | null;
  supplierId?: string;
  suppliers: Option[];
  lines: Array<{
    id: string; material: string; costCode: string; unit: string; requested: string;
    remaining?: string; quantity?: string; unitPrice?: string;
  }>;
}) {
  if (!suppliers.length) return <p>Add an active supplier in Shared records before drafting an order.</p>;
  return <PurchaseForm action={savePurchaseOrder.bind(null, requestId, orderId)}>
    <div className="field"><label htmlFor="supplierId">Supplier</label>
      <select id="supplierId" name="supplierId" defaultValue={supplierId ?? ""} required>
        <option value="">Choose a supplier</option>
        {suppliers.map(supplier => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
      </select>
    </div>
    <p className="mb-4 text-sm">Leave both fields blank for a line you aren’t ordering.</p>
    {lines.map(line => <fieldset className="border-t border-slate-200 py-3" key={line.id}>
      <legend className="text-sm font-semibold">{line.material} · {line.costCode}</legend>
      <input type="hidden" name="requestLineId" value={line.id} />
      <p className="mb-3 text-sm">Requested {line.requested} {line.unit}{line.remaining !== undefined && ` · Available to order ${line.remaining}`}</p>
      <div className="form-grid">
        <div className="field"><label htmlFor={`qty-${line.id}`}>Quantity ({line.unit})</label>
          <input id={`qty-${line.id}`} name="quantity" inputMode="decimal" defaultValue={line.quantity} />
        </div>
        <div className="field"><label htmlFor={`price-${line.id}`}>Unit price (PHP)</label>
          <input id={`price-${line.id}`} name="unitPrice" inputMode="decimal" defaultValue={line.unitPrice} />
        </div>
      </div>
    </fieldset>)}
    <button className="button button-primary">Save {orderId ? "changes" : "order draft"}</button>
  </PurchaseForm>;
}

export function ReviewForm({ action }: { action: PurchasingAction }) {
  return <PurchaseForm action={action}>
    <div className="field"><label htmlFor="review-reason">Review note (required for rejection)</label>
      <textarea id="review-reason" name="reason" maxLength={500} rows={2} />
    </div>
    <div className="flex gap-3">
      <button className="button button-primary" name="operation" value="approve">Approve</button>
      <button className="button button-secondary" name="operation" value="reject">Reject</button>
    </div>
  </PurchaseForm>;
}

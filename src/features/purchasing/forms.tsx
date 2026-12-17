"use client";

import { startTransition, useActionState, useState, type ReactNode } from "react";
import { saveMaterialRequest } from "./actions";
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

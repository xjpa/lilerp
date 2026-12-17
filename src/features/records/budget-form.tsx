"use client";

import { useActionState } from "react";
import { updateBudget } from "./actions";

export function BudgetForm({ projectId, codes }: {
  projectId: string;
  codes: { id: string; code: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(updateBudget.bind(null, projectId), {});
  if (!codes.length) return <p className="subtle mt-4">Create an active cost code in Shared records to set a budget.</p>;

  return <form action={action} className="mt-5">
    <div className="form-grid">
      <div className="field"><label htmlFor="costCodeId">Cost code</label>
        <select id="costCodeId" name="costCodeId" required>
          <option value="">Choose a cost code</option>
          {codes.map(({ id, code, name }) => <option key={id} value={id}>{code} · {name}</option>)}
        </select>
      </div>
      <div className="field"><label htmlFor="amount">Budget amount (PHP)</label>
        <input id="amount" name="amount" inputMode="decimal" required placeholder="25000.00" />
      </div>
    </div>
    <button className="button button-primary" disabled={pending}>Set budget</button>
    {state.message && <p className={state.ok ? "mt-3 text-sm" : "field-error"} role={state.ok ? "status" : "alert"}>{state.message}</p>}
  </form>;
}

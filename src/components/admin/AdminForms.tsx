"use client";
import { useRouter } from "next/navigation";
import { useActionState, useId, useTransition } from "react";
import {
  addResource,
  addSlot,
  decideResource,
  deleteResource,
  deleteSampleSlots,
  deleteSlot,
  importTimetable,
  setRole,
  type AdminState,
} from "@/app/actions/admin";
import { Button } from "../Button";
import { DataTable, td, th } from "../DataTable";
import { ResourceFields } from "../ResourceFields";

const field = "mt-1 block min-h-11 w-full rounded-sm border border-control px-3";
const fileInput =
  "mt-1 block min-h-11 w-full text-sm file:mr-3 file:min-h-11 file:rounded-sm file:border file:border-control file:bg-page file:px-4";
const idle: AdminState = { status: "idle" };

function Result({ state }: { state: AdminState }) {
  if (state.status === "idle") return null;
  return (
    <div className="mt-3">
      <p className={`rounded-sm px-3 py-2 ${state.status === "ok" ? "bg-ok" : "bg-error"}`} role={state.status === "error" ? "alert" : "status"}>
        {state.message}
      </p>
      {state.errors?.length ? (
        <div className="mt-2">
          <DataTable caption="Rows that need fixing">
            <thead>
              <tr>
                <th scope="col" className={th}>Line</th>
                <th scope="col" className={th}>Problem</th>
              </tr>
            </thead>
            <tbody>
              {state.errors.map((e) => (
                <tr key={`${e.line}${e.message}`}>
                  <th scope="row" className={`${td} font-mono`}>{e.line}</th>
                  <td className={td}>{e.message}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      ) : null}
    </div>
  );
}

export function TimetableImport() {
  const [state, action, pending] = useActionState(importTimetable, idle);
  const id = useId();
  return (
    <form action={action} className="max-w-2xl">
      <label htmlFor={`${id}-file`} className="block font-semibold">CSV file</label>
      <p id={`${id}-hint`} className="text-sm text-muted">
        First line: <code className="font-mono">batch,subject,experiment_slug,starts_at,ends_at</code>. Times like 2027-01-11 10:15 are India
        time. Every row is checked before anything is saved.
      </p>
      <input id={`${id}-file`} name="file" type="file" accept=".csv,text/csv" aria-describedby={`${id}-hint`} className={fileInput} />
      <label htmlFor={`${id}-csv`} className="mt-4 block font-semibold">Or paste the rows</label>
      <textarea id={`${id}-csv`} name="csv" rows={5} className="mt-1 block w-full rounded-sm border border-control p-3 font-mono text-sm" />
      <Button type="submit" className="mt-3" disabled={pending}>{pending ? "Checking" : "Check and import"}</Button>
      <Result state={state} />
    </form>
  );
}

export function SlotForm({ experiments, batches }: { experiments: { value: string; label: string }[]; batches: readonly string[] }) {
  const [state, action, pending] = useActionState(addSlot, idle);
  const id = useId();
  return (
    <form action={action} className="grid max-w-2xl gap-4 sm:grid-cols-2">
      <div>
        <label htmlFor={`${id}-b`} className="block font-semibold">Batch</label>
        <input id={`${id}-b`} name="batch" list={`${id}-bl`} required maxLength={12} className={field} />
        <datalist id={`${id}-bl`}>
          {batches.map((b) => (
            <option key={b} value={b} />
          ))}
        </datalist>
      </div>
      <div>
        <label htmlFor={`${id}-e`} className="block font-semibold">Experiment</label>
        <select id={`${id}-e`} name="subject_slug" required className={field}>
          {experiments.map((e) => (
            <option key={e.value} value={e.value}>{e.label}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-s`} className="block font-semibold">Starts (India time)</label>
        <input id={`${id}-s`} name="starts_at" type="datetime-local" required className={field} />
      </div>
      <div>
        <label htmlFor={`${id}-t`} className="block font-semibold">Ends (India time)</label>
        <input id={`${id}-t`} name="ends_at" type="datetime-local" required className={field} />
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>{pending ? "Saving" : "Add or replace this practical"}</Button>
        <Result state={state} />
      </div>
    </form>
  );
}

function useAct() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return {
    pending,
    run: (fn: () => Promise<{ ok: boolean }>, failMessage: string) =>
      start(async () => {
        const r = await fn();
        if (!r.ok) window.alert(failMessage);
        router.refresh();
      }),
  };
}

export type SlotView = { id: string; batch: string; experiment: string; when: string; isSample: boolean };

export function SlotTable({ slots }: { slots: SlotView[] }) {
  const { pending, run } = useAct();
  const samples = slots.filter((s) => s.isSample).length;
  return (
    <div>
      {samples ? (
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <p>
            {samples} sample {samples === 1 ? "row is" : "rows are"} in the timetable.
          </p>
          <Button onClick={() => window.confirm("Delete every sample row?") && run(deleteSampleSlots, "The sample rows could not be deleted.")} disabled={pending}>
            Delete sample rows
          </Button>
        </div>
      ) : null}
      <DataTable caption="Practicals in the timetable">
        <thead>
          <tr>
            <th scope="col" className={th}>Batch</th>
            <th scope="col" className={th}>Experiment</th>
            <th scope="col" className={th}>When</th>
            <th scope="col" className={th}><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {slots.length === 0 ? (
            <tr>
              <td colSpan={4} className={`${td} text-muted`}>No practicals yet. Import a CSV or add one above.</td>
            </tr>
          ) : (
            slots.map((s) => (
              <tr key={s.id}>
                <th scope="row" className={`${td} font-semibold`}>{s.batch}</th>
                <td className={td}>{s.experiment}{s.isSample ? " (sample)" : ""}</td>
                <td className={td}>{s.when}</td>
                <td className={td}>
                  <Button onClick={() => run(() => deleteSlot(s.id), "The practical could not be deleted.")} disabled={pending} aria-label={`Delete ${s.batch}, ${s.experiment}`}>
                    Delete
                  </Button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </DataTable>
    </div>
  );
}

export function AddResourceForm({ courses }: { courses: { slug: string; name: string }[] }) {
  const [state, action, pending] = useActionState(addResource, idle);
  return (
    <form action={action}>
      <ResourceFields courses={courses} />
      <Button type="submit" className="mt-4" disabled={pending}>{pending ? "Saving" : "Add to the library"}</Button>
      <Result state={state} />
    </form>
  );
}

export type ResourceView = { id: string; title: string; meta: string; href: string | null };

export function ResourceTable({ items, pendingOnly }: { items: ResourceView[]; pendingOnly: boolean }) {
  const { pending, run } = useAct();
  if (items.length === 0) return <p className="text-muted">{pendingOnly ? "No suggestions are waiting." : "No approved resources yet."}</p>;
  return (
    <ul className="divide-y divide-line border-y border-line">
      {items.map((r) => (
        <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
          <div className="min-w-0">
            {r.href ? (
              <a href={r.href} target="_blank" rel="noreferrer" className="font-semibold">
                {r.title}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            ) : (
              <span className="font-semibold">{r.title}</span>
            )}
            <span className="block text-sm text-muted">{r.meta}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {pendingOnly ? (
              <>
                <Button onClick={() => run(() => decideResource(r.id, "approved"), "Could not approve it.")} disabled={pending} aria-label={`Approve ${r.title}`}>
                  Approve
                </Button>
                <Button onClick={() => run(() => decideResource(r.id, "rejected"), "Could not reject it.")} disabled={pending} aria-label={`Reject ${r.title}`}>
                  Reject
                </Button>
              </>
            ) : (
              <Button
                onClick={() => window.confirm(`Delete "${r.title}"?`) && run(() => deleteResource(r.id), "Could not delete it.")}
                disabled={pending}
                aria-label={`Delete ${r.title}`}
              >
                Delete
              </Button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function RoleForm() {
  const [state, action, pending] = useActionState(setRole, idle);
  const id = useId();
  return (
    <form action={action} className="grid max-w-2xl gap-4 sm:grid-cols-[1fr_12rem]">
      <div>
        <label htmlFor={`${id}-e`} className="block font-semibold">Email</label>
        <input id={`${id}-e`} name="email" type="email" required className={field} />
      </div>
      <div>
        <label htmlFor={`${id}-r`} className="block font-semibold">Role</label>
        <select id={`${id}-r`} name="role" className={field}>
          <option value="student">Student</option>
          <option value="contributor">Contributor</option>
          <option value="reviewer">Reviewer</option>
          <option value="admin">Admin</option>
        </select>
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>{pending ? "Saving" : "Set role"}</Button>
        <Result state={state} />
      </div>
    </form>
  );
}

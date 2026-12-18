import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { libraryCourses } from "@content/library";
import { subjects } from "@content/subjects";
import { Main, PageLoading } from "@/components/AppShell";
import { AddResourceForm, ResourceTable, RoleForm, SlotForm, SlotTable, TimetableImport, type ResourceView, type SlotView } from "@/components/admin/AdminForms";
import { EmptyState } from "@/components/EmptyState";
import { TopBar } from "@/components/TopBar";
import { site } from "@/config/site";
import { currentUserWithRole, isStaff } from "@/lib/auth";
import { KIND_LABEL, type PublicResource } from "@/lib/data/public";
import { accountsEnabled } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

const ROMAN = ["I", "II", "III", "IV"];
const when = (s: string, e: string) => {
  const d = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: site.timeZone });
  const t = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: site.timeZone });
  return `${d.format(new Date(s))} to ${t.format(new Date(e))}`;
};

export default function AdminPage() {
  return (
    <>
      <TopBar crumbs={[{ label: "Admin" }]} />
      <Main>
        <h1 className="text-title font-semibold">Admin</h1>
        {accountsEnabled ? (
          <Suspense fallback={<PageLoading />}>
            <AdminBody />
          </Suspense>
        ) : (
          <div className="mt-4 max-w-[70ch]">
            <EmptyState title="Accounts are not set up yet">
              The timetable and library are edited here once Supabase is connected. Until then the overview uses the sample timetable in{" "}
              <code className="font-mono">content/timetable.sample.ts</code>. See the README.
            </EmptyState>
          </div>
        )}
      </Main>
    </>
  );
}

async function AdminBody() {
  const { sb, user, role } = await currentUserWithRole();
  if (!sb || !user) redirect("/signin?next=/admin");
  if (!isStaff(role)) {
    return (
      <div className="mt-4 max-w-[70ch]">
        <EmptyState title="This page is for reviewers and admins">Ask an admin to give your account the reviewer role.</EmptyState>
      </div>
    );
  }
  const isAdmin = role === "admin";
  const title = new Map<string, string>(subjects.flatMap((s) => s.experiments.map((e) => [`${s.slug}/${e.slug}`, `${s.shortName} ${e.number}. ${e.shortTitle}`] as const)));

  const [{ data: slotRows }, { data: resRows }] = await Promise.all([
    isAdmin ? sb.from("practical_slots").select("id, batch, subject, experiment_slug, starts_at, ends_at, is_sample").order("starts_at") : Promise.resolve({ data: [] }),
    sb.from("resources").select("id, course, module, kind, title, source_label, permission_note, external_url, storage_key, status, checked_by, checked_on").in("status", ["pending", "approved"]).order("created_at", { ascending: false }),
  ]);

  const slots: SlotView[] = (slotRows ?? []).map((r) => ({
    id: r.id,
    batch: r.batch,
    experiment: title.get(`${r.subject}/${r.experiment_slug}`) ?? `${r.subject}/${r.experiment_slug}`,
    when: when(r.starts_at, r.ends_at),
    isSample: r.is_sample,
  }));
  const view = (r: NonNullable<typeof resRows>[number]): ResourceView => ({
    id: r.id,
    title: r.title,
    href: r.storage_key ? `/api/resources/${r.id}/file` : r.external_url,
    meta: `${libraryCourses.find((c) => c.slug === r.course)?.shortName ?? r.course} Module ${ROMAN[r.module - 1]}, ${KIND_LABEL[r.kind as PublicResource["kind"]]}. Source: ${r.source_label}. Permission: ${r.permission_note}.${r.checked_by ? ` Checked by ${r.checked_by}, ${r.checked_on}.` : ""}`,
  });
  const pendingRes = (resRows ?? []).filter((r) => r.status === "pending").map(view);
  const approvedRes = (resRows ?? []).filter((r) => r.status === "approved").map(view);
  const experiments = subjects.flatMap((s) => s.experiments.map((e) => ({ value: `${s.slug}/${e.slug}`, label: `${s.shortName} ${e.number}. ${e.shortTitle}` })));
  const courses = libraryCourses.map((c) => ({ slug: c.slug, name: c.name }));

  return (
    <div>
      <p className="mt-1 text-muted">Signed in as {user.email}, {role}.</p>

      <nav aria-label="On this page" className="mt-4">
        <ul className="flex flex-wrap gap-x-5 gap-y-1">
          {isAdmin ? <li><a href="#timetable">Timetable</a></li> : null}
          <li><a href="#review">Waiting for review ({pendingRes.length})</a></li>
          <li><a href="#add-resource">Add a resource</a></li>
          <li><a href="#library">Library</a></li>
          {isAdmin ? <li><a href="#roles">Roles</a></li> : null}
        </ul>
      </nav>

      {isAdmin ? (
        <section aria-labelledby="timetable" className="mt-10">
          <h2 id="timetable" className="text-lg font-semibold">Timetable</h2>
          <p className="mt-1 mb-4 max-w-[70ch] text-muted">Students see these dates on the overview. A row for the same batch and experiment replaces the old one.</p>
          <TimetableImport />
          <h3 className="mt-8 mb-3 font-semibold">Add one practical</h3>
          <SlotForm experiments={experiments} batches={site.batches} />
          <h3 className="mt-8 mb-3 font-semibold">Current timetable</h3>
          <SlotTable slots={slots} />
        </section>
      ) : null}

      <section aria-labelledby="review" className="mt-12">
        <h2 id="review" className="mb-3 text-lg font-semibold">Waiting for review</h2>
        <p className="mb-3 max-w-[70ch] text-muted">Approve only what has a clear source and may be shared. Approving records your name and today&rsquo;s date.</p>
        <ResourceTable items={pendingRes} pendingOnly />
      </section>

      <section aria-labelledby="add-resource" className="mt-12">
        <h2 id="add-resource" className="mb-3 text-lg font-semibold">Add a resource</h2>
        <AddResourceForm courses={courses} />
      </section>

      <section aria-labelledby="library" className="mt-12">
        <h2 id="library" className="mb-3 text-lg font-semibold">In the library</h2>
        <ResourceTable items={approvedRes} pendingOnly={false} />
      </section>

      {isAdmin ? (
        <section aria-labelledby="roles" className="mt-12">
          <h2 id="roles" className="text-lg font-semibold">Roles</h2>
          <p className="mt-1 mb-3 max-w-[70ch] text-muted">Reviewers check resources. Admins also edit the timetable and roles. The person must have signed in once.</p>
          <RoleForm />
        </section>
      ) : null}
    </div>
  );
}

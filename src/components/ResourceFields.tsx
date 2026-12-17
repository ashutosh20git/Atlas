import { useId } from "react";
import { UploadField } from "./UploadField";

const field = "mt-1 block min-h-11 w-full rounded-sm border border-control px-3";

/** Fields shared by the student suggestion form and the admin form. */
export function ResourceFields({ courses, fixedCourse }: { courses: { slug: string; name: string }[]; fixedCourse?: string }) {
  const id = useId();
  const f = (n: string) => `${id}-${n}`;
  return (
    <div className="grid max-w-2xl gap-4">
      {fixedCourse ? (
        <input type="hidden" name="course" value={fixedCourse} />
      ) : (
        <div>
          <label htmlFor={f("course")} className="block font-semibold">Course</label>
          <select id={f("course")} name="course" className={field} required>
            {courses.map((c) => (
              <option key={c.slug} value={c.slug}>{c.name}</option>
            ))}
          </select>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={f("module")} className="block font-semibold">Module</label>
          <select id={f("module")} name="module" className={field} required>
            {[1, 2, 3, 4].map((m) => (
              <option key={m} value={m}>Module {["I", "II", "III", "IV"][m - 1]}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={f("kind")} className="block font-semibold">Type</label>
          <select id={f("kind")} name="kind" className={field} required>
            <option value="notes">Notes</option>
            <option value="slides">Slides</option>
            <option value="past_paper">Past paper</option>
            <option value="assignment">Assignment</option>
            <option value="lab_manual">Lab manual</option>
          </select>
        </div>
      </div>
      <div>
        <label htmlFor={f("title")} className="block font-semibold">Title</label>
        <input id={f("title")} name="title" required minLength={3} maxLength={160} className={field} />
      </div>
      <div>
        <label htmlFor={f("source")} className="block font-semibold">Source</label>
        <p id={f("source-hint")} className="text-sm text-muted">Where it comes from. For an old paper: &ldquo;SPPU paper, mapped to Module II&rdquo;, with the original course code and exam session.</p>
        <input id={f("source")} name="source_label" required minLength={3} maxLength={200} aria-describedby={f("source-hint")} className={field} />
      </div>
      <div>
        <label htmlFor={f("perm")} className="block font-semibold">Permission</label>
        <p id={f("perm-hint")} className="text-sm text-muted">Why it may be shared here. Do not add textbook scans, paid notes or faculty slides without permission.</p>
        <input id={f("perm")} name="permission_note" required minLength={5} maxLength={300} aria-describedby={f("perm-hint")} className={field} />
      </div>
      <div>
        <label htmlFor={f("url")} className="block font-semibold">Link</label>
        <input id={f("url")} name="external_url" type="url" placeholder="https://" maxLength={500} className={field} />
      </div>
      <UploadField />
    </div>
  );
}

'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { FileText, SearchX } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { AssignmentVote } from '@/components/AssignmentVote';
import { api } from '@/lib/client';
import type { Assignment } from '@/lib/types';

function AssignmentList() {
  const query = useSearchParams().get('q')?.trim() || '';
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api(`/api/assignments?q=${encodeURIComponent(query)}`)
      .then(data => { if (active) { setAssignments(data.assignments); setError(''); } })
      .catch(() => { if (active) setError('Could not load assignments'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [query]);

  return <AppShell><div className="assignment-page">
    <div className="assignment-heading"><h1>{query ? `Assignments for “${query}”` : 'Assignments'}</h1><p>Resources shared by your campus community</p></div>
    {loading ? <div className="empty">Loading assignments…</div>
      : error ? <div className="empty">{error}. Check your Supabase environment settings.</div>
      : assignments.length === 0 ? <div className="empty-state"><div className="empty-icon"><SearchX size={28}/></div><h2>{query ? 'No matching assignments' : 'No assignments yet'}</h2><p>{query ? 'Try another search.' : 'Uploaded assignments will appear here.'}</p></div>
      : <div className="assignment-feed">{assignments.map(assignment => <article className="assignment-post" key={assignment.id}>
        <div className="assignment-post-meta"><span className="assignment-post-icon"><FileText size={15}/></span><strong>{assignment.subject}</strong><span>·</span><span>{assignment.uploader_name}</span><span>·</span><time>{new Date(assignment.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</time></div>
        <Link href={`/assignments/${assignment.id}`} className="assignment-post-link"><h2>{assignment.title}</h2>{assignment.description && <p>{assignment.description}</p>}</Link>
        <div className="assignment-post-footer"><AssignmentVote id={assignment.id} upvotes={assignment.upvote_count} downvotes={assignment.downvote_count} initialVote={assignment.my_vote}/><span>Semester {assignment.semester} · {assignment.academic_year}</span><Link href={`/assignments/${assignment.id}`}>Open assignment</Link></div>
      </article>)}</div>}
  </div></AppShell>;
}

export default function AssignmentsPage() { return <Suspense><AssignmentList/></Suspense>; }

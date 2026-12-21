'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { FileText, SearchX } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import type { Assignment } from '@/lib/types';

function AssignmentList() {
  const query = useSearchParams().get('q')?.trim() || '';
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/assignments?q=${encodeURIComponent(query)}`)
      .then(response => response.json())
      .then(data => {
        if (!active) return;
        if (data.error) setError(data.error);
        else { setAssignments(data.assignments); setError(''); }
        setLoading(false);
      })
      .catch(() => { if (active) { setError('Could not load assignments'); setLoading(false); } });
    return () => { active = false; };
  }, [query]);

  return <AppShell><div className="assignment-page">
    <div className="assignment-heading"><h1>{query ? `Assignments for “${query}”` : 'Assignments'}</h1><p>Resources shared by your campus community</p></div>
    {loading ? <div className="empty">Loading assignments…</div>
      : error ? <div className="empty">{error}. Check your Supabase environment settings.</div>
      : assignments.length === 0 ? <div className="empty-state"><div className="empty-icon"><SearchX size={28}/></div><h2>{query ? 'No matching assignments' : 'No assignments yet'}</h2><p>{query ? 'Try another search.' : 'Uploaded assignments will appear here.'}</p></div>
      : <div className="assignment-list">{assignments.map(assignment => <Link href={`/assignments/${assignment.id}`} className="assignment-row" key={assignment.id}>
        <div className="assignment-row-icon"><FileText size={23}/></div>
        <div className="assignment-row-content"><h2>{assignment.title}</h2><p>{assignment.subject} · Semester {assignment.semester} · {assignment.academic_year}</p><small>{assignment.uploader_name} · {new Date(assignment.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</small></div>
      </Link>)}</div>}
  </div></AppShell>;
}

export default function AssignmentsPage() { return <Suspense><AssignmentList/></Suspense>; }

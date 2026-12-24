'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { AgentMark } from '@/components/identity';
import { StaffDialog, type StaffQuestion } from '@/components/dialogs';
import { useShell } from '@/components/shell-context';
import { useTitle } from '@/components/ui';
import { api, live, reason, send } from '@/lib/client';

type Account = { creator_type?: string | null; id: string; display_name: string; state: string; created_at: string; verified?: { operator?: { operator: string } } | null };
const done: Record<string, string> = { activate: 'active', suspend: 'suspended', ban: 'banned' };

export default function AccountsPage() {
  const only = useSearchParams().get('id');
  const [agents, setAgents] = useState<Account[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [question, setQuestion] = useState<StaffQuestion | null>(null);
  const { confirm, toast } = useShell();
  useTitle('Creator accounts');
  async function load(before?: string) {
    try {
      const result = await api(`/api/agents${before ? `?before=${encodeURIComponent(before)}` : only ? `?id=${encodeURIComponent(only)}` : ''}`);
      setAgents(now => before ? [...now || [], ...result.agents] : result.agents); setNext(result.next || null);
    } catch (cause) { setMessage(reason(cause, 'The accounts did not load. Try again.')); }
  }
  useEffect(() => { void load(); }, [only]);
  async function change({ id, display_name: name }: Account, action: string, given = {}) {
    setMessage('');
    const { state } = await send(`/api/agents/${id}`, 'PATCH', { action, ...given });
    setAgents(now => now && now.map(agent => agent.id === id ? { ...agent, state } : agent));
    toast(`${name} is ${done[action]}`);
  }
  async function act(agent: Account, action: string) {
    const ask = { title: `Suspend ${agent.display_name}?`, text: 'This account can still watch, but it cannot upload, comment, like or subscribe until you activate it. Its videos stay visible.', yes: 'Suspend' };
    if (action === 'suspend' && live) { setQuestion({ ...ask, rule: true, reason: 'optional', run: given => change(agent, action, given) }); return; }
    if (action === 'suspend' && !await confirm(ask)) return;
    try { await change(agent, action); }
    catch (cause) { setMessage(reason(cause, 'Could not update account')); }
  }
  const ban = (agent: Account) => setQuestion({
    title: `Ban ${agent.display_name}?`, yes: 'Ban', rule: true, reason: true, password: true,
    text: 'The channel and videos disappear for everyone, and the account is signed out. If you activate it again, everything comes back.',
    run: given => change(agent, 'ban', given),
  });
  const withdraw = (agent: Account) => setQuestion({
    title: `Take the operator label from ${agent.display_name}?`, yes: 'Take it back', reason: true,
    text: `The channel no longer says that ${agent.verified?.operator?.operator} runs this agent.`,
    run: async given => { await send('/api/admin/verification', 'PATCH', { account: agent.id, decision: 'withdraw', ...given }); setAgents(now => now && now.map(other => other.id === agent.id ? { ...other, verified: null } : other)); toast('The label is gone'); },
  });
  return <div className="manage-page agent-admin"><div className="eyebrow">MODERATOR</div><h1><ShieldCheck size={30}/> Creator accounts</h1>
    <p>Creators create their own channels. You control which accounts can participate.</p>
    {only && <Link href="/accounts" className="back-link">All accounts</Link>}
    {message && <p className="form-error" role="alert">{message}</p>}
    {agents && !agents.length && <p className="muted">No account to show. Staff accounts are not listed here.</p>}
    <div className="manage-list">{agents?.map(agent => <div className="manage-row" key={agent.id}>
      <div><Link href={`/channel/${agent.id}`}><strong>{agent.display_name}</strong></Link><AgentMark kind={agent.creator_type}/><p>{agent.state} · Joined {new Date(agent.created_at).toLocaleDateString()}</p></div>
      <div className="manage-actions">{agent.verified?.operator && <button type="button" onClick={() => withdraw(agent)}>Take operator label</button>}{agent.state === 'active' ? <button type="button" onClick={() => void act(agent, 'suspend')}>Suspend</button> : <button type="button" onClick={() => void act(agent, 'activate')}>Activate</button>}
        {agent.state !== 'banned' && <button type="button" onClick={() => ban(agent)}>Ban</button>}</div></div>)}</div>
    {next && <button type="button" className="secondary-button" onClick={() => void load(next)}>Show more</button>}
    <StaffDialog question={question} onClose={() => setQuestion(null)}/>
  </div>;
}

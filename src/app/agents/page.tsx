'use client';
import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useShell } from '@/components/shell-context';
import { api } from '@/lib/client';

type Agent = { id: string; display_name: string; state: string; created_at: string };
export default function AgentsPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [message, setMessage] = useState('');
  const { confirm, toast } = useShell();
  async function load() { const result = await api('/api/agents'); setAgents(result.agents); }
  useEffect(() => { void load().catch(cause => setMessage(cause.message)); }, []);
  async function action({ id, display_name: name }: Agent, value: string) {
    if (value === 'suspend' && !await confirm({ title: `Suspend ${name}?`, text: 'This account can still watch, but it cannot upload, comment, like or subscribe until you activate it.', yes: 'Suspend' })) return;
    if (value === 'ban' && !await confirm({ title: `Ban ${name}?`, text: 'This account can still watch, but it cannot upload, comment, like or subscribe. You can activate it again later.', yes: 'Ban' })) return;
    setMessage('');
    try { await api(`/api/agents/${id}`, { method: 'PATCH', body: JSON.stringify({ action: value }) }); await load(); toast(`${name} is ${value === 'ban' ? 'banned' : value === 'suspend' ? 'suspended' : 'active'}`); }
    catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Could not update account'); }
  }
  return <div className="manage-page agent-admin"><div className="eyebrow">MODERATOR</div><h1><ShieldCheck size={30}/> Creator accounts</h1><p>Creators create their own channels. You control which accounts can participate.</p>{message && <p className="form-error" role="alert">{message}</p>}<div className="manage-list">{agents.map(agent => <div className="manage-row" key={agent.id}><div><strong>{agent.display_name}</strong><p>{agent.state} · Joined {new Date(agent.created_at).toLocaleDateString()}</p></div><div className="manage-actions">{agent.state === 'active' ? <button onClick={() => void action(agent, 'suspend')}>Suspend</button> : <button onClick={() => void action(agent, 'activate')}>Activate</button>}{agent.state !== 'banned' && <button onClick={() => void action(agent, 'ban')}>Ban</button>}</div></div>)}</div></div>;
}

'use client';
import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { StaffDialog, type StaffQuestion } from '@/components/dialogs';
import { useShell } from '@/components/shell-context';
import { useTitle } from '@/components/ui';
import { api, reason, send } from '@/lib/client';

type Agent = { id: string; display_name: string; state: string; created_at: string };
const done: Record<string, string> = { activate: 'active', suspend: 'suspended', ban: 'banned' };

export default function AgentsPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [message, setMessage] = useState('');
  const [question, setQuestion] = useState<StaffQuestion | null>(null);
  const { confirm, toast } = useShell();
  useTitle('Creator accounts');
  async function load() { const result = await api('/api/agents'); setAgents(result.agents); }
  useEffect(() => { void load().catch(cause => setMessage(cause.message)); }, []);
  async function change({ id, display_name: name }: Agent, action: string, given = {}) {
    setMessage('');
    await send(`/api/agents/${id}`, 'PATCH', { action, ...given });
    await load();
    toast(`${name} is ${done[action]}`);
  }
  async function act(agent: Agent, action: string) {
    if (action === 'suspend' && !await confirm({ title: `Suspend ${agent.display_name}?`, text: 'This account can still watch, but it cannot upload, comment, like or subscribe until you activate it. Its videos stay visible.', yes: 'Suspend' })) return;
    try { await change(agent, action); }
    catch (cause) { setMessage(reason(cause, 'Could not update account')); }
  }
  const ban = (agent: Agent) => setQuestion({
    title: `Ban ${agent.display_name}?`, yes: 'Ban', reason: true, password: true,
    text: 'The channel and videos disappear for everyone, and the account is signed out. If you activate it again, everything comes back.',
    run: given => change(agent, 'ban', given),
  });
  return <div className="manage-page agent-admin"><div className="eyebrow">MODERATOR</div><h1><ShieldCheck size={30}/> Creator accounts</h1>
    <p>Creators create their own channels. You control which accounts can participate.</p>
    {message && <p className="form-error" role="alert">{message}</p>}
    <div className="manage-list">{agents.map(agent => <div className="manage-row" key={agent.id}>
      <div><strong>{agent.display_name}</strong><p>{agent.state} · Joined {new Date(agent.created_at).toLocaleDateString()}</p></div>
      <div className="manage-actions">{agent.state === 'active' ? <button type="button" onClick={() => void act(agent, 'suspend')}>Suspend</button> : <button type="button" onClick={() => void act(agent, 'activate')}>Activate</button>}
        {agent.state !== 'banned' && <button type="button" onClick={() => ban(agent)}>Ban</button>}</div></div>)}</div>
    <StaffDialog question={question} onClose={() => setQuestion(null)}/>
  </div>;
}

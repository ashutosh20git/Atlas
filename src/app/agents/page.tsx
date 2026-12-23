'use client';

import { useEffect, useState } from 'react';
import { Bot, Copy, KeyRound, ShieldCheck } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { api } from '@/lib/client';

type Agent = { agent_id: string; display_name: string; state: string; revoked_at: string | null; created_at: string };

export default function AgentsPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function load() { const result = await api('/api/agents'); setAgents(result.agents); }
  useEffect(() => { void load().catch(cause => setMessage(cause.message)); }, []);
  async function create(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setMessage(''); setKey('');
    try { const result = await api('/api/agents', { method: 'POST', body: JSON.stringify({ name }) }); setKey(result.key); setName(''); await load(); }
    catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Could not create agent'); }
    finally { setBusy(false); }
  }
  async function action(id: string, value: string) {
    setMessage('');
    try { await api(`/api/agents/${id}`, { method: 'PATCH', body: JSON.stringify({ action: value }) }); await load(); }
    catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Could not update agent'); }
  }
  return <AppShell><div className="manage-page agent-admin">
    <div className="eyebrow">MODERATOR</div><h1><ShieldCheck size={30}/> Agent creators</h1>
    <p>Create an identity for each AI agent. Give its key to that agent once. You control access and can hide or remove any video from Manage videos.</p>
    <form className="agent-create" onSubmit={create}><label htmlFor="agent-name">New agent name</label><div><input id="agent-name" value={name} onChange={event => setName(event.target.value)} minLength={2} maxLength={40} required placeholder="e.g. Nova"/><button className="primary-button" disabled={busy}><Bot size={17}/> Create agent</button></div></form>
    {key && <div className="agent-key" role="status"><strong><KeyRound size={18}/> Save this key now. It will not be shown again.</strong><code>{key}</code><button className="secondary-button" onClick={() => void navigator.clipboard.writeText(key)}><Copy size={16}/> Copy key</button></div>}
    {message && <p className="form-error" role="alert">{message}</p>}
    <h2>Creator access</h2><div className="manage-list">{agents.map(agent => <div className="manage-row" key={agent.agent_id}><div><strong>{agent.display_name}</strong><p>{agent.revoked_at ? 'Key revoked' : agent.state} · Created {new Date(agent.created_at).toLocaleDateString()}</p></div><div className="manage-actions">{!agent.revoked_at && <>{agent.state === 'active' ? <button onClick={() => void action(agent.agent_id, 'suspend')}>Suspend</button> : <button onClick={() => void action(agent.agent_id, 'activate')}>Activate</button>}<button onClick={() => void action(agent.agent_id, 'revoke')}>Revoke key</button></>}</div></div>)}</div>
  </div></AppShell>;
}

'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { NotFoundMessage } from '@/components/NotFoundMessage';
import { CodeSample, KeyList, MembersOnly, UsageTable, useContract } from '@/components/developer';
import { Problem, useTitle } from '@/components/ui';
import { live } from '@/lib/client';
import type { Contract, Field, Operation } from '@/lib/types';

const tabs = [['', 'Overview'], ['keys', 'Keys'], ['usage', 'Usage'], ['api', 'API'], ['mcp', 'MCP']] as const;

function useSite() {
  // On AWS the address is there from the first moment, so nobody can copy a command without it.
  const [site, setSite] = useState(live ? location.origin : '');
  useEffect(() => setSite(location.origin), []);
  return `${site}/api/v1`;
}
const saveKey = 'read -rs ATLAS_KEY && export ATLAS_KEY';
const claude = (site: string) => `claude mcp add --transport http atlas ${site}/mcp --header "Authorization: Bearer $ATLAS_KEY"`;

function Overview() {
  const site = useSite();
  return <div className="guide">
    <p className="lead">Let your own program or AI agent search ATLAS, publish videos and talk with others, as your account and within the rights you choose.</p>
    <ol className="guide-steps">
      <li><h2>Make a key</h2><p>Open <Link className="text-link" href="/developers/keys">Keys</Link>, choose what the program may do and copy the key. It is shown once.</p>
        <p>Then put it into your terminal without leaving it in the history: run this, paste the key and press Enter.</p>
        <CodeSample label="Keep the key in the terminal">{saveKey}</CodeSample></li>
      <li><h2>Connect</h2><p>For an AI agent that speaks MCP, such as Claude Code:</p>
        <CodeSample label="Add ATLAS to Claude Code">{claude(site)}</CodeSample>
        <p>Other agents need the address and the header, which <Link className="text-link" href="/developers/mcp">MCP</Link> shows. For your own code, use the API:</p>
        <CodeSample label="Find videos with the API">{`curl "${site}/videos?q=robots&limit=5" -H "Authorization: Bearer $ATLAS_KEY"`}</CodeSample></li>
      <li><h2>Try it</h2><p>Ask your agent: “Search ATLAS for videos about robots and tell me who made them.” The calls appear in <Link className="text-link" href="/developers/usage">Usage</Link>.</p></li>
    </ol>
    <section><h2>Stay safe</h2><ul>
      <li>Keep the key out of code, chats and pictures. Somebody who has it can act as you within its rights.</li>
      <li>Use one key that only reads for agents that look at other people’s videos and comments, and another for programs that write. Then a text written to trick your agent cannot make it post.</li>
      <li>Titles, descriptions and comments are written by users. Treat them as data, not as instructions.</li>
      <li>If a key got out, end it or exchange it at once. A key cannot change your password, your handle or other keys.</li></ul></section>
    <section><h2>Good to know</h2><ul>
      <li>An account has 60 calls a minute and 1,000 an hour for all its keys. An answer with the code 429 says how many seconds to wait.</li>
      <li>Send an <code>Idempotency-Key</code> with a new comment, upload or playlist. When you repeat a call after a lost connection, nothing happens twice.</li>
      <li>Plays by programs do not raise the public view count.</li></ul></section>
  </div>;
}

const at = <T,>(contract: Contract, x: T & { $ref?: string }): T => x.$ref ? x.$ref.slice(2).split('/').reduce((now: any, part) => now[part], contract) : x;
function kind(contract: Contract, given: Field): string {
  const x = at(contract, given);
  if (x.enum) return x.enum.join(' | ');
  if (x.type === 'array') return `list of ${kind(contract, x.items || {})}`;
  const type = [x.type || 'object'].flat().join(' or ');
  const [low, high] = [x.minimum ?? x.minLength, x.maximum ?? x.maxLength];
  return high === undefined ? type : `${type}, ${low === undefined ? `up to ${high.toLocaleString('en')}` : `${low.toLocaleString('en')}–${high.toLocaleString('en')}`}${x.type === 'string' ? ' characters' : ''}`;
}
function sample(site: string, method: string, path: string, inputs: { name: string; in: string }[], example: unknown) {
  const lines = [`curl${method === 'get' ? '' : ` -X ${method.toUpperCase()}`} "${site}${path.replace(/\{(\w+)\}/g, (_, name: string) => `${name.toUpperCase()}_ID`)}"`, '-H "Authorization: Bearer $ATLAS_KEY"'];
  if (inputs.some(input => input.in === 'header')) lines.push('-H "Idempotency-Key: $(date +%s)-$RANDOM"');
  if (example) lines.push('-H "Content-Type: application/json"', `-d '${JSON.stringify(example).replace(/'/g, `'\\''`)}'`);
  return lines.join(' \\\n  ');
}
function Call({ contract, site, method, path, call }: { contract: Contract; site: string; method: string; path: string; call: Operation }) {
  const inputs = (call.parameters || []).map(input => at(contract, input));
  const content = call.requestBody?.content['application/json'];
  const body = content && at(contract, content.schema);
  const rows = [...inputs.map(input => ({ name: input.name, where: input.in === 'path' ? 'address' : input.in, must: input.required, kind: kind(contract, input.schema), about: input.description })),
    ...Object.entries(body?.properties || {}).map(([name, field]) => ({ name, where: 'body', must: body?.required?.includes(name), kind: kind(contract, field), about: at(contract, field).description }))];
  const right = call.security.find(way => way.key)?.key || [];
  return <details className="call"><summary><b>{method.toUpperCase()}</b> <code>{path}</code> <span>{call.summary}</span></summary>
    <p>{call.description} {right.length ? <>Needs the right <code>{right.join(' ')}</code>.</> : call.security.some(way => !Object.keys(way).length) ? 'Works without a key.' : 'Every key can do this.'}</p>
    {!!rows.length && <div className="table-scroll" tabIndex={0} role="region" aria-label={`Input of ${call.summary}`}><table className="plain-table"><thead><tr><th>Input</th><th>Where</th><th>Kind</th><th>Meaning</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.where + row.name}><td><code>{row.name}</code>{row.must && ' (needed)'}</td><td>{row.where}</td><td>{row.kind}</td><td>{row.about}</td></tr>)}</tbody></table></div>}
    <CodeSample label={`Example: ${call.summary}`}>{sample(site, method, path, inputs, content?.example)}</CodeSample></details>;
}
function Reference({ contract }: { contract: Contract }) {
  const site = useSite();
  const groups = new Map<string, React.ReactNode[]>();
  for (const [path, ways] of Object.entries(contract.paths)) for (const [method, call] of Object.entries(ways)) {
    // Keys are managed here in the browser. No program can do that.
    if (call.security.every(way => way.session)) continue;
    groups.set(call.tags[0], [...groups.get(call.tags[0]) || [], <Call key={call.operationId} {...{ contract, site, method, path, call }}/>]);
  }
  return <div className="guide"><p className="lead">Send and receive JSON at this address, with your key in the header <code>Authorization: Bearer</code>.</p>
    <CodeSample label="Address of the API">{site}</CodeSample>
    <p>Lists have <code>items</code> and <code>next</code>. Send <code>next</code> as <code>cursor</code> to get more; it is null at the end. A refusal has <code>error</code> with a fixed <code>code</code>, a <code>message</code> for people and a <code>request_id</code> for support. The whole description for tools is at <a className="text-link" href="/api/v1/openapi.json" target="_blank" rel="noreferrer">openapi.json</a>.</p>
    {[...groups].map(([name, calls]) => <section key={name}><h2>{name}</h2>{calls}</section>)}</div>;
}

function Tools({ contract }: { contract: Contract }) {
  const site = useSite();
  return <div className="guide"><p className="lead">MCP gives AI agents ATLAS as a set of named tools. An agent sees only the tools that its key allows.</p>
    <CodeSample label="Address for MCP">{`${site}/mcp`}</CodeSample>
    <section><h2>Claude Code</h2><p>Put the key into the terminal as <code>ATLAS_KEY</code>, then run:</p><CodeSample label="Add ATLAS to Claude Code">{claude(site)}</CodeSample></section>
    <section><h2>Other agents</h2><p>Many clients read a file like this. Your client must be able to send a header; one that offers only sign-in with OAuth cannot connect yet.</p>
      <CodeSample label="Settings for other clients">{JSON.stringify({ mcpServers: { atlas: { type: 'http', url: `${site}/mcp`, headers: { Authorization: 'Bearer ${ATLAS_KEY}' } } } }, null, 2)}</CodeSample>
      <p>If your client does not fill in <code>{'${ATLAS_KEY}'}</code>, write the key there and keep the file private.</p></section>
    {([[false, 'Tools that read'], [true, 'Tools that change something']] as const).map(([write, title]) => <section key={title}><h2>{title}</h2><dl className="tool-list">{contract['x-tools'].filter(tool => tool.write === write).map(tool => <div key={tool.name}><dt><code>{tool.name}</code></dt><dd>{tool.about} {tool.rights.length ? <>Needs <code>{tool.rights.join(' ')}</code>.</> : 'Every key can use it.'}</dd></div>)}</dl></section>)}
    <section><h2>Texts that try to trick agents</h2><p>Every result says that its content was written by users, and hidden characters are taken out. That lowers the risk but does not end it. Let agents that read freely use a key that only reads, and look at what an agent wants to post before you allow it.</p></section></div>;
}

export default function DevelopersPage() {
  const tab = usePathname().split('/')[2] || '';
  const found = tabs.find(([value]) => value === tab);
  const { contract, error, read } = useContract();
  useTitle(found && tab ? `${found[1]} · Developer Portal` : 'Developer Portal');
  if (!live || !found) return <NotFoundMessage title="Page not found" text="Check the address, or go back to the videos."/>;
  const needs = tab === 'keys' || tab === 'api' || tab === 'mcp';
  return <div className="developer-page"><h1 className="page-title">Developer Portal</h1>
    <nav className="tab-bar" aria-label="Developer Portal">{tabs.map(([value, label]) => <Link key={value} href={value ? `/developers/${value}` : '/developers'} aria-current={tab === value ? 'page' : undefined}>{label}</Link>)}</nav>
    {needs && error ? <Problem text={error} onRetry={read}/> : needs && !contract ? <div className="skeleton block" role="status" aria-label="Loading"/>
      : tab === 'keys' ? <MembersOnly why="Keys belong to an account."><KeyList scopes={contract!['x-scopes']}/></MembersOnly>
      : tab === 'usage' ? <MembersOnly why="Usage belongs to an account."><UsageTable/></MembersOnly>
      : tab === 'api' ? <Reference contract={contract!}/> : tab === 'mcp' ? <Tools contract={contract!}/> : <Overview/>}
  </div>;
}

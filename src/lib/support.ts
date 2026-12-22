export type SupportStatus = 'open' | 'in_review' | 'assigned' | 'resolved';
export type SupportTicket = {
  id: string; requester_id: string; requester_email: string; subject: string;
  description: string; jira_key: string; status: SupportStatus;
  assigned_team: string | null; reply: string | null; reply_sent_at: string | null;
  created_at: string; updated_at: string;
};

function jiraConfig() {
  const base = process.env.JIRA_BASE_URL?.replace(/\/$/, '');
  const email = process.env.JIRA_EMAIL;
  const token = process.env.JIRA_API_TOKEN;
  if (!base || !/^https:\/\/[^/]+$/.test(base) || !email || !token) throw new Error('Jira is not configured');
  return { base, authorization: `Basic ${Buffer.from(`${email}:${token}`).toString('base64')}` };
}

export async function jiraRequest(path: string, method: string, body: unknown) {
  const { base, authorization } = jiraConfig();
  const response = await fetch(`${base}/rest/api/3/${path}`, {
    method, headers: { Authorization: authorization, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body), cache: 'no-store',
  });
  if (!response.ok) throw new Error(`Jira request failed (${response.status})`);
  return response.status === 204 ? null : response.json();
}

export function jiraDocument(value: string) {
  return { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: value }] }] };
}

export async function createJiraTicket(subject: string, description: string, requesterEmail: string) {
  const project = process.env.JIRA_PROJECT_KEY;
  const issueType = process.env.JIRA_ISSUE_TYPE || 'Task';
  if (!project) throw new Error('Jira project is not configured');
  const data = await jiraRequest('issue', 'POST', { fields: {
    project: { key: project }, issuetype: { name: issueType }, summary: subject,
    description: jiraDocument(`${description}\n\nRequester: ${requesterEmail}`),
  } });
  if (!data?.key || !/^[A-Z][A-Z0-9_]*-\d+$/.test(data.key)) throw new Error('Jira did not return a ticket key');
  return data.key as string;
}

export async function assignJiraTicket(key: string, team: string) {
  if (!team) {
    await jiraRequest(`issue/${encodeURIComponent(key)}/assignee`, 'PUT', { accountId: null });
    return;
  }
  let mapping: Record<string, string>;
  try { mapping = JSON.parse(process.env.JIRA_TEAM_ACCOUNT_IDS || '{}'); }
  catch { throw new Error('Jira team mapping is invalid'); }
  const accountId = mapping[team];
  if (!accountId || typeof accountId !== 'string') throw new Error('No Jira assignee is configured for this team');
  await jiraRequest(`issue/${encodeURIComponent(key)}/assignee`, 'PUT', { accountId });
}

export async function sendSupportReply(ticket: SupportTicket) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.SUPPORT_FROM_EMAIL;
  if (!apiKey || !from) throw new Error('Support email is not configured');
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': `support-reply/${ticket.id}` },
    body: JSON.stringify({ from, to: [ticket.requester_email], subject: `Re: ${ticket.subject} [${ticket.jira_key}]`, text: ticket.reply }),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`Email delivery failed (${response.status})`);
}

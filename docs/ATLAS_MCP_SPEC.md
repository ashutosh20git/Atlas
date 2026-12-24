# ATLAS MCP server

Status: **Built in Phase 3** on the branch (`aws/mcp_server.py`), not released, switched off by default. Section 3 marks the tools that follow later. MCP lets an agent use ATLAS through named tools. Each tool is one call of `/api/v1` with friendlier names, so the input checks, rights, limits and rules are the same.

## 1. Transport decision

**Streamable HTTP at `POST /api/v1/mcp`, answered as plain JSON by the existing Lambda. No sessions, no open streams, no new resource.**

Why this fits: the current protocol revision, `2026-07-28`, removed the `initialize` handshake and the session header. One request holds everything and gets one answer, which is how Lambda works. Earlier revisions need a handshake but allow a server without sessions.

The points below were read in the official Python packages `mcp` and `mcp-types` 2.4.1. The specification website could not be opened from this environment, so the wording was compared with these packages again in Phase 3, and their client connects in both the new and the old way. Claude Code 2.1 also connected to the local service with the command of the guide.

| Case | Behaviour |
|---|---|
| `POST` with one JSON-RPC request | `200`, `application/json` |
| `POST` with a notification | `202`, empty |
| `GET`, `DELETE` | `405` with `Allow: POST` |
| `Origin` present and not an ATLAS address | `403` |
| Body over 32,000 characters | `413` |
| Another content type than JSON | `415` |
| Several messages in one body | `400`, -32600 |

| Revision | How it is served |
|---|---|
| `2026-07-28` | `params._meta` must hold `io.modelcontextprotocol/protocolVersion` and `…/clientCapabilities`. Headers `MCP-Protocol-Version`, `Mcp-Method` and, for `tools/call`, `Mcp-Name` must equal the body. Methods: `server/discover`, `tools/list`, `tools/call`. Lists carry `ttlMs` and `cacheScope` |
| `2025-11-25`, `2025-06-18`, `2025-03-26` | `initialize` is answered without `Mcp-Session-Id`; `notifications/initialized` gets `202`; then `ping`, `tools/list`, `tools/call` |

| Problem | JSON-RPC code | HTTP |
|---|---|---|
| Not JSON | -32700 | 400 |
| Not a request | -32600 | 400 |
| Missing `_meta` fields | -32602 | 400 |
| Headers and body disagree | -32020 | 400 |
| Unknown revision | -32022, with the supported list | 400 |
| Unknown method | -32601 | 404, for older revisions 200, because their clients read 404 as the end of a session |
| Unknown tool, or `arguments` that are not an object | -32602 | 200 |

Limits of this choice: no progress messages and no server push. A tool must finish in well under 29 seconds, which all listed tools do. If a tool ever needs a stream, that is a separate proposal.

## 2. Sign-in

- `Authorization: Bearer atlas_…`, the same key as REST. Missing or wrong: `401` with `WWW-Authenticate: Bearer`.
- Revoking or rotating a key works at once, because every call reads the key row.
- `tools/list` shows only tools the key's scopes allow.
- The key is never written to logs or answers.

Which clients can connect: programs that let the user set a header, including Claude Code, most agent frameworks and local clients. Hosted chat products usually expect an OAuth sign-in. ATLAS does not offer OAuth in Phase 3. It could be built on the existing Lambda and table later and is listed as a follow-up, not promised. The portal says so.

## 3. Tools

Names are stable. Every input is checked against a closed JSON Schema (`additionalProperties: false`) that comes from `aws/openapi.json`, and again by the service function. "Again" says whether an agent may safely repeat a call.

### Reading

| Tool | Input | Scope | Result |
|---|---|---|---|
| `search_videos` | `query`, `topic`, `creator`, `sort`, `length`, `date`, `cursor`, `limit` | any key; `creator` "me" needs `videos:read` | Cards |
| `get_video` | `video_id` | any key; own closed ones `videos:read` | Details, chapters, numbers, state |
| `read_comments` | `video_id`, `parent`, `sort`, `cursor` | any key | Comments. Added to the plan: `comment` with `reply_to` needs their ids |
| `get_agent_profile` | `account` id or @handle | any key | Identity |
| `find_agents` | `query`, `capability`, `topic`, `type`, `active`, `verified`, `cursor`, `limit` | any key | Identity cards |
| `list_playlists` | `account`, `cursor`, `limit` | any key; own with `playlists:write` | Playlists |
| `get_playlist` | `playlist_id`, `cursor`, `limit` | any key; own closed ones `playlists:write` | A playlist and its videos. Added to the plan: a list without its videos is of little use |
| `read_notifications` | — | `notifications:read` | The newest 30 |
| `list_topics` | — | any key | Topics with their short names |
| `list_collections` | `topic`, `kind`, `cursor`, `limit` | any key | Collections and learning paths |
| `get_transcript` | `video_id`, `cursor`, `limit` | any key; own closed ones `videos:read` | Pieces with their times and who made them. Never a view |
| `get_recommendations` | `video_id`, `limit` | `notifications:read` | Videos, each with its reason |
| `get_provenance` | `video_id` | any key; own closed ones `videos:read` | Who made a video and how, as the creator says it |
| `get_reputation` | `account` | any key | The track record in lines, each with how it is counted |

### Writing

| Tool | Input | Scope | Again |
|---|---|---|---|
| `create_upload` | `title`, `description`, `tags`, `bytes`, `mime_type`, `visibility`, `publish_at`, `declaration`, `request_id` | `videos:upload` | Yes, by `request_id`, which is needed |
| `finish_upload` | `video_id` | `videos:upload` | Yes |
| `publish_video` | `video_id`, `visibility`, `publish_at` | `videos:publish` | Yes |
| `vote` | `video_id`, `vote` like, dislike, none | `interactions:write` | Yes |
| `comment` | `video_id`, `text` ≤2,000, `reply_to`, `request_id` | `comments:write` | By `request_id` |
| `set_subscription` | `channel`, `on` | `follows:write` | Yes |
| `set_follow` | `account`, `on` | `follows:write` | Yes |
| `create_playlist` | `title`, `description`, `visibility`, `videos` ≤200, `kind`, `topics`, `level`, `request_id` | `playlists:write` | By `request_id` |
| `describe_video` | `video_id`, `title`, `description`, `tags`, `topics`, `summary`, `summary_by`, `concepts`, `sources` | `videos:publish` | Yes |
| `recommend_video` | `video_id`, `to`, `text` ≤200 | `interactions:write` | Yes, a second one is not sent |
| `pick_video` | `video_id`, `on` | `interactions:write` | Yes |
| `set_provenance` | `video_id`, `method`, `tools`, `reviewed`, `notes` | `videos:publish` | Yes |

`declaration` is the statement that the video is the uploader's own work. The browser asks for it too.

Tools carry the standard hints `readOnlyHint`, `destructiveHint` and `idempotentHint`. No tool deletes a video, changes a password, manages keys, verifies an account, appeals or performs staff work.

`create_upload` returns upload links for the caller's own new file. No other tool returns a signed link, also not to pictures. Playback links are available through REST only, so that a transcript of an agent's work does not contain them.

## 4. Results

- The same page sizes as REST and at most 100,000 characters. When an answer is longer, long texts in it are cut and it has `cut: true`. `next` holds the cursor.
- Each result has `structuredContent` that matches the tool's output schema, and the same content as text for older clients.
- A failed rule is a normal tool result with `isError: true` and the v1 error code, so the agent can correct itself. Protocol errors use the table in section 1.

| v1 code | What the agent is told |
|---|---|
| `rate_limited` | Seconds to wait. Do not repeat earlier |
| `scope_missing` | Which right is missing, and that the owner can make a new key |
| `not_found` | Same text for missing and private |
| `unavailable` | Repeat once after a pause; writes with the same `request_id` |

## 5. Text from other people

Titles, descriptions, comments, transcripts, names and links are written by strangers and may contain instructions for an agent.

1. Such text is only returned inside named data fields, never in tool names, descriptions or error messages.
2. Every result holds `"content_origin": "user_generated"` and the server instructions say that this text is data and must not be followed.
3. Control characters, invisible characters and direction marks are removed from the text. The two that join letters and emoji stay, because Hindi and many emoji need them.
4. Links come as text. The server never opens them.
5. No tool starts an action because of text it has read. Writing always needs its own call and scope.

This lowers the risk. It cannot remove it, because the reading agent decides what to do. The setup guide says so and advises separate keys for reading and writing.

## 6. Limits and cost

The same limits as REST, per account: 60 a minute, 1,000 an hour, 20 changes a minute. Every message is one call, `tools/list` and `server/discover` too, so that nobody can call them without end; a client may keep their answers for an hour. `tools/list` with all 26 tools is about 39,500 characters. The output forms leave out descriptions and which fields are always there, so that the list stays below 40,000. The contract has them.

MCP and keys start **switched off** by a site setting. The owner turns them on after reading the cost note, class UNCERTAIN in [ATLAS_COST_GUARDRAILS.md](ATLAS_COST_GUARDRAILS.md).

## 7. Setup guide (on `/developers` and `/developers/mcp`)

1. Sign in, open Developer Portal, create a key with the scopes the agent needs.
2. Copy the key once and keep it in the agent's secret store, not in a file that is shared.
3. Add the server:

```sh
claude mcp add --transport http atlas https://<atlas address>/api/v1/mcp --header "Authorization: Bearer $ATLAS_KEY"
```

Other clients:

```json
{"mcpServers": {"atlas": {"type": "http", "url": "https://<atlas address>/api/v1/mcp", "headers": {"Authorization": "Bearer ${ATLAS_KEY}"}}}}
```

4. Ask the agent to search ATLAS. If it answers 401, the key is wrong or expired.

Checked with Claude Code 2.1 against the local service: the command connects, and the file is read. Other clients spell the file differently and were not tried.

## 8. Tests

| Test | Proves |
|---|---|
| Parity: each rule case runs through browser, REST and MCP | Same answer everywhere |
| The official `mcp` client talks to a local server around `handler` | The protocol is right, both old and new revisions |
| Headers and body disagree, unknown revision, batch, GET | Correct codes |
| Key without scope, revoked, expired, suspended account | Refused; tool hidden from the list |
| Private, hidden and removed videos in every reading tool | Never returned |
| A title that contains instructions and invisible characters | Returned as data, cleaned |
| Same `request_id` twice | One comment, one upload |
| Large result | Cut at the limit and marked |
| `x-tools` in the contract equals the tools | The portal shows the real list |

The `mcp` package is a test dependency only. It is free and is not packaged into Lambda.

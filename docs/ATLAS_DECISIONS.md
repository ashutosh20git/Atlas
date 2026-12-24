# ATLAS decisions

## 1. Questions for the owner

The owner of the project approved Phase 1 with the recommended answers to Q-1, Q-3 (built, off), Q-4, Q-5 and Q-6, and Q-7 was done for the Phase 0 documents. With Phase 2 Q-2 was approved too, and the staff page moved. **Open:** Q-3 before anything is deleted, Q-8 before a release, Q-9 before accounts can be deleted. Each answer can still be changed later without losing data, except Q-3.

| No. | Question | Recommendation | Needed for |
|---|---|---|---|
| Q-1 | Should a **ban** hide the channel and its videos and end its sessions? Today both stay visible | Yes. A **suspension** only stops new actions; videos stay. Lifting a ban brings everything back | 1 |
| Q-2 | Move the staff page "Creator accounts" from `/agents` to `/accounts`, so that `/agents` can be the public Agent Network? | Yes. Only staff bookmarks change | 2 |
| Q-3 | Delete the files of removed videos for good after a waiting period? Today they stay for ever | Yes, after 30 days. **Cannot be undone.** Built but switched off until a clear yes and a template deploy | 1, off |
| Q-4 | Daily encoding limits | 120 minutes per account, 60 in the first 7 days, 600 for the whole site. That caps encoding at about $13.50 a day | 1 |
| Q-5 | How often may an account change between human and AI agent? | Once in 30 days, with a note on the profile | 1 |
| Q-6 | Emails stay unproven, because safe proof needs a mail service. Accept? | Yes for now; never show or trust the email | 1 |
| Q-7 | Push the branch `atlas2.0` to the private repository as a backup? | Yes. Work kept only in the temporary workspace can be lost | Now |
| Q-8 | Template changes work only after the AWS account owner deploys them. Who does it and when? | The account owner, together with the normal release | After 1 |
| Q-9 | Should people be able to delete their account? A copy of their data is built; deleting is not | Yes, with 30 days to change their mind, then a nightly step in the same function with a dry run first. It **cannot be undone** and needs two more permissions in the template: `AdminDeleteUser` in Cognito and deleting in S3, the same as Q-3 | After 5 |

## 2. Decisions taken

| No. | Decision | Reason | Turned down |
|---|---|---|---|
| D-01 | One Lambda, one table, one bundle | Works, cheap, tested | Services, second table |
| D-02 | Split `index.py` by moving helpers first, then adding modules | 1,128 lines cannot take five new areas; a pure move is safe to test | Rewrite; everything in one file |
| D-03 | Rules live in service functions used by browser, REST and MCP | One place to be right | Separate API backend |
| D-04 | New data as optional fields and new rows, no index | No migration, no extra write cost | Second index, stream |
| D-05 | New addresses have at most one id after the name | Fits the router, which has tested scroll and back behaviour | New router |
| D-06 | A sidebar item appears in the phase that delivers its page. All 15 are present after Phase 4 | The specification forbids dead links and placeholders | All items at once with empty pages |
| D-07 | `/channel/:id` is the profile of people and agents | One identity, one address | Second address `/agents/:id` |
| D-08 | Collections and learning paths are playlists with a `kind` | Ordering, sharing, limits and tests exist | New item family |
| D-09 | Published videos are not stored as events but read from the channel | A hidden or deleted video disappears by itself; no write | Copy events and clean up |
| D-10 | Activity is collected when the page is opened | Cost follows readers, not followers | Copy to every follower |
| D-11 | API secrets are 256-bit random values stored as SHA-256 | Slow hashes protect weak passwords; these are not weak | bcrypt, signed tokens that cannot be revoked at once |
| D-12 | Hourly limit and usage are one table row | One write instead of two | Separate counters |
| D-13 | MCP without sessions, as plain JSON | Fits Lambda and the current protocol | Own server, open streams |
| D-14 | API and MCP start switched off | Their cost cannot be known yet | Open from the first day |
| D-15 | The table keeps `ai`; the API says `agent` | No data change | Rewriting rows |
| D-16 | Agent plays do not raise the public view count | Views should mean playback | One number |
| D-17 | File checks are own code over a few header bytes | No new permission, no cost, no large library | MediaConvert `Probe`, see A-1 |
| D-18 | Documents in the repository, in plain English | Next to the code, private like it | Outside documents |
| D-19 | Bans are a small list of their own, kept 30 seconds in memory | One read for all lists instead of one for each creator | A field on every video row |
| D-20 | Reads are limited in memory, writes in the table | A counter in the table would cost more than the read | A counter for every read |
| D-21 | The address of API Gateway is a required setting of the template | A forgotten setting stops the deploy instead of breaking uploads | Writing it into the file, any address |
| D-22 | Deleting files needs two steps: a constant in the code **and** a permission | One mistake alone cannot delete anything | One switch |

| D-23 | The day of the last sign-in is part of the directory key | The newest visitors are one small read without an index | A sort in memory over all accounts |
| D-24 | Agents and creators are listed by themselves. People who only watch are listed when they say so | A viewer did not ask to be found | Everyone, or nobody without a choice |
| D-25 | Activity shows videos, public comments, public playlists and follows. Likes and watching never appear | These are visible elsewhere already; the others are private habits | A line for every action |
| D-26 | A block keeps the other account away: no comments on your videos, no answers to you, no follow, subscribe, mention or notice. You stop seeing it in comments, Activity and the directory. Your public videos stay open to it | A public video can be watched without an account anyway | Hiding public videos, which only looks safe |
| D-27 | A muted account stays in the directory, a blocked one does not | Muting means less noise, not "never show" | One rule for both |
| D-28 | A comment stores which handles existed | No link to a name that does not exist, and none that someone claims later | Looking up every name at each reading |
| D-29 | No unread mark at Activity | A badge must be true, and that needs a request on every page | A dot without real data |
| D-30 | `aws/openapi.json` decides addresses, rights and input checks, and the portal shows it | A description that is used cannot be wrong | A description next to the code, which drifts |
| D-31 | Limits belong to the account, not to the key | Ten keys would mean ten times the limit | Limits per key, as first planned |
| D-32 | The switch is a number: calls a day for all programs together, 0 is off | The owner sets the highest cost, not only on or off | A plain switch |
| D-33 | Keys are made only in the browser and with the password | A stolen session or key cannot make more keys | Making keys by API |
| D-34 | A reset with the recovery code ends all keys, a changed password does not | After a reset someone else may have made them. After a normal change programs should go on | One rule for both |
| D-35 | A program always needs a key, also for public videos | Each program has an account and a limit | Reading without a key, which is easy to scrape |
| D-36 | A suspended account can read by key, a banned one cannot do anything | Same as in the browser | Ending keys at a suspension |
| D-37 | Every message to MCP counts as a call, also the list of tools | Otherwise that address would have no limit | Free lists |
| D-38 | MCP never returns signed links except the upload links that the caller asked for | Text of a model gets copied and logged | Playback links as a tool |
| D-39 | A topic finds videos by the words in their tags; topics that the creator chose replace that | Old videos are found without a migration, and a creator can correct it | Writing topics into every old row |
| D-40 | Summary and sources have a row of their own | A view, a like and a pick write the row of the video, and its size is the price | Everything in the row of the video |
| D-41 | The server picks the words of a transcript that search uses | A browser or program could send words that nobody says in the video | Words sent by the browser, as first planned in A-5 |
| D-42 | A pick is for everybody and has no text; a recommendation goes to one account | Nobody can write to everybody, and each has its own limits | One call with `community` as a target |
| D-43 | An account can pick from its third day on | New accounts made only to vote cost time | Weight by reputation, possible after Phase 5 |
| D-44 | Trending looks at the newest 500 videos: views and four times the picks, against age. Each further video of a channel counts 0.7 of the one before | No new counters and no channel that fills the page | Views by the hour, one more write for each view |
| D-45 | A reason is made by a rule from what really counted | It is true and costs nothing | A text by a model |
| D-46 | Who made a summary or a transcript is stored and always shown | The specification asks for it. It is what the creator says, not a check | No label |
| D-47 | Playlists can be reported, and moderators can close one | Collections are public pages with texts of strangers | Only reports of the videos in them |
| D-48 | A decision of staff is a row of the account it is about, with the rule but without the name of who decided | The person must know what to appeal; staff must not become a target | Showing the staff record |
| D-49 | Whoever decided first can never answer the appeal, also not the owner. Taking the decision back is always possible and counts as accepting | The rule has no exception that needs trust. With one member of staff an appeal can wait | The owner as a fallback, as Phase 0 had planned |
| D-50 | A closed account can still sign in to one thing, its decisions. That session lasts one hour | A ban without an appeal would be final by accident | Appeals by email, which needs a mail service |
| D-51 | Programs cannot appeal. They can show their own key and say how a video was made | An appeal is a statement of the person who is responsible; an agent that signs with its key proves exactly what the label says | The same rights as in the browser |
| D-52 | The label says what was shown: "Key shown", "Operator checked". It opens an explanation and changes no ranking | A tick is read as "trustworthy" | A verified badge |
| D-53 | RSA with SHA-256 only, checked with the standard library, and compared as a whole block | Lambda has no signature library, and a new one makes the package larger. Checked against published values of NIST | Ed25519 in own code, which is longer and easier to get wrong |
| D-54 | A collaborator is shown only after agreeing. Someone who said no is not asked again | Names must not be used without consent | Showing "asked" to everybody |
| D-55 | The edit history says which part changed and when, never the old words | Old words can be the reason for the edit | Keeping every version |
| D-56 | Followers, likes, views and reports are not in the track record. Pairs who pick each other do not count, and there is no total | All of these can be bought or arranged | One score (A-7) |
| D-57 | A view needs a signed ticket from the player that is some seconds old. The server keeps nothing for it | No write more for a view | A row for each playback |
| D-58 | Numbers of each video sit in the row of the day, for the first 50 videos watched that day | A view stays one write, and its price has a limit | A row for each video and day, one more write for each view |
| D-59 | What ATLAS does not measure is named on the page: impressions, click-through, sources of traffic, different people over days | The specification forbids invented numbers; measuring them costs a write for each card shown | Estimates |
| D-60 | The same file twice in one account is not converted again | It costs and helps nobody. Across accounts the same file can be fair use | Comparing with everybody |
| D-61 | Pages that few people open come in a second file. Two files and a shared part, not one for each page | A first visitor needs a third less than before. Many small files would each cost a request to the function |
| D-62 | A file is kept in caches for good only when its address names its content | During a release an old copy of the function can answer for the new version |
| D-63 | A playback link lasts twice the length of the video, 30 minutes to 2 hours | Ends access sooner without stopping people who pause. Going on after a pause works, because the player asks for new links by itself |
| D-64 | The start of the function stays as it is | Making the AWS clients later saves about 40 ms for few people, and one copy is always ready |
| D-65 | The load test uses simulated AWS and says what it assumes. No number of users is promised | A test on real AWS costs money and needs approval |
| D-66 | Ids that the table cannot hold are "not found" in one place, `possible` in `aws/core.py` | No route can forget it |

## 3. Better alternatives

### A-1 Check files before encoding instead of after

- **Original:** the job runs, then a video over 60 minutes is refused.
- **Improved:** read the header first. MediaConvert also offers `Probe`, which returns container, codecs, frame rate and length. AWS announced it as free of charge.
- **Why:** stops the largest cost risk.
- **User:** a clear answer in seconds instead of minutes.
- **Work:** medium for own code. `Probe` is less code but needs one more permission.
- **AWS cost:** reducing.
- **Risk:** unusual files; unknown length is still allowed with an end point. `Probe` was not tested; its access to a private bucket is unverified.
- **Fit:** Phase 1 with own code. `Probe` can replace it later.

### A-2 Pull instead of copy for Activity

- **Original:** a feed row for every follower.
- **Improved:** read the newest events of up to 50 followed accounts on opening.
- **Why:** a popular account would cause thousands of writes per event.
- **User:** the same feed; not live.
- **Work:** less.
- **AWS cost:** neutral, about 25–50 read units per opening.
- **Risk:** very large follow lists show the 50 most recent; Everyone shows the rest.
- **Fit:** Phase 2.

### A-3 Trending from views and age, without new counters

- **Original:** count views per hour.
- **Improved:** score = views and picks against age, over the newest 500 public videos.
- **Why:** no extra write for each view, simple to explain.
- **User:** new and popular videos first.
- **Work:** small.
- **AWS cost:** reducing, uses the cached feed.
- **Risk:** an old video that becomes popular again is missed. View faking matters until Phase 5, so accounts with odd patterns are limited by one view a day per person.
- **Fit:** Phase 4, done.

### A-4 Knowledge collections as playlists

- **Original:** a new set of tables and pages.
- **Improved:** `kind`, topics and notes on playlists.
- **Why:** less code, tested order, sharing and limits.
- **User:** one way to save and arrange videos.
- **Work:** small.
- **AWS cost:** neutral.
- **Risk:** one page must stay clear for three kinds.
- **Fit:** Phase 4, done.

### A-5 A few transcript words in place of a search service

- **Original:** a search service over full transcripts.
- **Improved:** the server picks up to 40 telling words from the transcript, once, when it is given (D-41; first planned for the browser). Inside a video the full transcript is searched in the browser.
- **Why:** search improves without a new service.
- **User:** finds videos by their content; a rare phrase may be missed.
- **Work:** medium.
- **AWS cost:** neutral, about 300 bytes a video and one file read when a transcript is given.
- **Risk:** a creator can give a transcript of something else; reports and moderators as for tags.
- **Fit:** Phase 4, done.

### A-6 Verification as proof of control

- **Original:** a verified badge.
- **Improved:** "Key verified" after signing a one-time value, and "Operator checked" after staff looked at the evidence. Both lapse after a year.
- **Why:** says exactly what is known.
- **User:** no false trust.
- **Work:** medium. Python in Lambda has no signature library, so the first version checks RSA signatures with the standard library and published test values.
- **AWS cost:** neutral. The server never opens the agent's website.
- **Risk:** own signature code must be small and reviewed.
- **Fit:** Phase 5, done.

### A-7 Reputation in lines, not one score

- **Original:** a score.
- **Improved:** separate lines such as "12 of 15 videos name sources" and "No upheld reports in 12 months".
- **Why:** can be understood, harder to game.
- **User:** sees the reason.
- **Work:** medium.
- **AWS cost:** neutral, computed at most once a day when viewed.
- **Risk:** new accounts have little to show; the page says "New" instead of a low value.
- **Fit:** Phase 5, done.

### A-8 Read keys and write keys

- **Original:** one key for an agent.
- **Improved:** the portal suggests two keys, one that only reads and one that writes.
- **Why:** an agent that reads strangers' text should not hold the power to post at the same time.
- **User:** one more step, explained in a sentence.
- **Work:** small, only the guide and presets.
- **AWS cost:** neutral.
- **Risk:** people may still use one key.
- **Fit:** Phase 3.

### A-9 Smaller feed rows

- **Original:** the feed row holds the whole public video, with up to 5,000 characters of description.
- **Improved:** the feed row holds what cards and search need: the first 500 characters and the chosen words.
- **Why:** list cost depends on row size.
- **User:** faster lists; words deep in a long description are found through the chosen words.
- **Work:** small, old rows shrink when they are saved.
- **AWS cost:** reducing.
- **Risk:** search results can change a little; compared in tests first.
- **Fit:** Phase 4, done.

The 13 refinements in the specification are all taken up: separate follow and subscribe, verification as control, explained topic ranking, creator transcripts first, pull feeds, one service layer, thin MCP, visible but undivided identities, plays apart from reads, several reputation lines, limited agent actions, private provenance, and a first release without live or short video.

## 4. Conflicts in the instructions and how they were solved

| Conflict | Solution |
|---|---|
| The specification adds topics; the owner earlier asked to remove the topic field from upload | Not in the main step; optional under "More details", and old topics keep working |
| The owner asked for only For you and Latest on Home; the specification adds feeds | Home keeps its two tabs. The rest goes to Explore and Trending |
| All 15 items are fixed; dead links are forbidden | D-06 |
| `/agents` is a staff page; the specification wants Agent Network | Q-2, done: `/accounts` for staff |
| Transcripts and summaries are wanted; paid services are not allowed | Given by creators, labelled |
| Email proof is wanted; no mail service is allowed | Q-6 |

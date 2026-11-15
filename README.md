# Persona - your news, on a silver platter

Persona is a personalised news newsletter with **no UI**: you talk to a chatbot, it asks for your email, topics
and preferred time, then emails you a newsletter (links + summaries) every day at the time you chose.
It is a single **n8n** workflow (`workflows/persona.json`).

```
persona/
├── workflows/persona.json   <- import this into n8n (generated)
├── src/                     <- readable source of the Code nodes
│   ├── config.json          <- limits and tunables (rate limits, freshness, ...)
│   ├── lib/                 <- security, storage, schedule, news, email, commands
│   └── nodes/               <- one script per Code node
├── tools/build.js           <- src/ -> workflows/persona.json
├── tests/run.js             <- 39 offline tests (auth, security, scheduling, newsletter, AI, GDPR)
├── docs/                    <- GDPR.md, SECURITY.md, ARCHITECTURE.md
└── docker-compose.yml       <- n8n + Mailpit (fake inbox) for local testing
```

> **Language:** the chatbot, the emails and the AI summaries are in **French**, the sources are French newspapers
> (franceinfo, Le Parisien, Libération, Le Monde) + Google News France. The commands themselves stay in English.
> Other languages: change the feed URLs in `tools/build.js`, the `hl=fr&gl=FR&ceid=FR:fr` part of `src/nodes/topic-news.js` and the texts.

## How it works (30 seconds)

| Part | What it does |
|---|---|
| **Chat Trigger** | The only entry point: registration, login, topics, time, export, delete... |
| **Schedule (every minute)** | Finds users whose time slot has come (in *their* time zone). |
| **News** | 4 French RSS feeds (franceinfo, Le Parisien, Libération, Le Monde) + one Google News search per topic, only items < 48 h old. |
| **Filtering** | Keyword scoring per user (every topic covered, duplicates and already-sent stories removed) keeps the best candidates. |
| **AI** | An LLM picks the best stories for the reader and writes a short summary of each (optional personal "style"). If the AI is down or not configured, the keyword ranking is used instead: the newsletter always goes out. |
| **Email** | HTML newsletter via SMTP, with a one-click unsubscribe link. |
| **Storage** | n8n workflow static data (built in, nothing to install). |

The AI step works with **any OpenAI-compatible chat API** (OpenAI, Groq, Gemini, Mistral, a local Ollama...), see
step 3 of the configuration. Without an AI key the project still works (keyword ranking, no summaries).

## 1. Install

### Option A - Docker (recommended, includes a fake inbox)

```bash
docker compose up -d
```
- n8n: <http://localhost:5678> (create the owner account on first start)
- Fake inbox (Mailpit): <http://localhost:8025>

### Option B - n8n already installed (npx / desktop / server)

Start n8n with this environment variable (needed so Code nodes may use Node's `crypto`):

```bash
NODE_FUNCTION_ALLOW_BUILTIN=crypto npx n8n
```
(Windows PowerShell: `$env:NODE_FUNCTION_ALLOW_BUILTIN="crypto"; npx n8n`)

No community node is needed. Data storage needs no setup (see "Data storage" below).

## 2. Import and configure the workflow

1. In n8n: **Workflows -> Add workflow -> ⋯ menu -> Import from file** -> choose `workflows/persona.json`.
2. **Create the SMTP credential** (Credentials -> Create -> *SMTP*) and select it in the two email nodes:
   `Send verification email` and `Send newsletter`.

   | Setup | Host | Port | User / Password | SSL |
   |---|---|---|---|---|
   | Docker + Mailpit (test) | `mailpit` | `1025` | any value (e.g. `a` / `a`) | off |
   | Gmail | `smtp.gmail.com` | `465` | your address / an **app password** | on |
   | Any provider | see provider docs | | | |

3. **AI credential** (optional but recommended): *Credentials -> Create -> Header Auth*, Name `Authorization`,
   Value `Bearer <your API key>`. Select it in the node `AI summarize`. Then fill `aiUrl` and `aiModel` in **Settings**:

   | Provider | aiUrl | aiModel (example) |
   |---|---|---|
   | **Groq (default, free tier)** | `https://api.groq.com/openai/v1/chat/completions` | `openai/gpt-oss-120b` |
   | OpenAI | `https://api.openai.com/v1/chat/completions` | `gpt-4o-mini` |
   | Gemini | `https://generativelanguage.googleapis.com/v1beta/openai/chat/completions` | a current Gemini model name |
   | Ollama (local, free) | `http://localhost:11434/v1/chat/completions` (`host.docker.internal` from Docker) | `llama3.2` + set *Authentication: None* in the node |

   Groq API key: <https://console.groq.com> -> *API Keys* (starts with `gsk_`). The free tier is limited to about
   8,000 tokens per minute: each newsletter uses ~3-4k, so beyond ~2 newsletters in the same minute the next ones
   are sent with the keyword ranking instead of AI summaries.
   Model names change: check your provider's list. No key? Leave the node as is: the AI call fails silently and the
   keyword ranking is used.
4. Open the **Settings** node and edit the values:
   - `fromEmail`: the sender address (must be allowed by your SMTP server; any value works with Mailpit).
   - `unsubscribeUrl`: public URL of the unsubscribe webhook, i.e. `<your n8n URL>/webhook/persona-unsubscribe`
     (default `http://localhost:5678/webhook/persona-unsubscribe` works locally).
5. **Publish the workflow** (button **Publish** top-right on n8n 2.x; on n8n 1.x it is the *Active* toggle). This is
   required: n8n only persists user data and runs the schedule for *published* workflows, and the public chat URL
   only exists once published. After each change in the editor, publish again.

No credential is stored in the JSON: you enter yours in n8n, never in the repo.

## 3. Use it through the chatbot

Open the Chat Trigger node -> copy the **production Chat URL** and open it in your browser. Do not use *Open chat*
in the editor for real tests: manual executions do not save user data. Then:

```
help
privacy                                        <- what is stored and your rights
register you@example.com MyPassw0rd accepte    <- "accepte" (or "agree") = consent (GDPR)
verify you@example.com 123456                  <- the 6-digit code from the email
topics ia, espace, formule 1                   <- up to 10, comma-separated
time 08:30 Europe/Paris                        <- 24h time + time zone
profile                                        <- check your settings
```

Other commands: `login <email> <password>`, `logout`, `stories <1-10>`, `style short and funny` (how the AI writes your summaries, `style reset` to undo), `sendnow` (test), `unsubscribe`,
`resubscribe`, `export`, `delete confirm`.

> Passwords are sent through the chat: use HTTPS in production and a password you do not reuse elsewhere.

## 4. Quickly test a scheduled sending

Two ways, both work with the Docker/Mailpit setup (read the email at <http://localhost:8025>):

- **Instant:** after `topics ...`, type `sendnow`. The scheduler runs every minute, so the email arrives within ~1 minute.
- **Real schedule:** set a time 2-3 minutes from now, e.g. it is 14:07 in Paris -> `time 14:10 Europe/Paris`,
  wait for 14:10. A user is "due" from the chosen minute up to 2 hours after it (so a restart does not lose the
  slot) and receives **at most one newsletter per day**; changing the time with `time ...` re-arms it.

Successful executions are not saved (security, see *Security notes*), so check the result in the inbox (Mailpit).
To watch a run step by step, temporarily enable *Workflow settings -> Save successful production executions*, then
switch it back off: a due user goes through the RSS nodes, `Select candidates`, `AI summarize`, `Compose newsletters`,
`Send newsletter` and `Mark sent`.

Full manual test checklist (security, GDPR, edge cases): `docs/GDPR.md`, `docs/SECURITY.md`.
Automated tests (no n8n needed, Node 18+): `npm test` (or `node tools/build.js && node tests/run.js`).

## Data storage

User data lives in the workflow's *static data* (n8n's built-in persistent store, in the n8n database). Consequences:
- it persists across restarts as long as the workflow is **published**;
- executions started manually from the editor do not save changes - test through the real chat URL;
- it is meant for prototype scale (a few hundred users, `maxUsers` in `src/config.json`). For more, swap `getDb()`
  in `src/lib/storage.js` for Postgres / n8n Data Tables.

## Changing the behaviour

Edit `src/` (or the tunables in `src/config.json`), then `node tools/build.js` and re-import the workflow.
Feeds are the four `RSS Feed Read` nodes (change the URL, or add a node and add its name to `feeds` in
`src/nodes/select-candidates.js`).

## Security notes

- n8n does **not** keep successful executions of this workflow (`saveDataSuccessExecution: none` in the workflow
  settings): otherwise the passwords typed in the chat would be readable in the *Executions* tab. Failed executions are
  still kept for debugging. To debug temporarily: *Workflow settings -> Save successful production executions*, then
  switch it back off.
- AI summaries are plain text: markup is removed and any link written by the model (`https://...`, `www....`,
  `site.com`) is deleted, so a booby-trapped article cannot slip a phishing link into the newsletter. Article links
  always come from our own data, never from the AI.
- Threat model and manual security tests: `docs/SECURITY.md`.

## Known limits (honest list)

- Static data is saved as a whole at the end of each execution: if a chat message changes something **while a newsletter
  is being sent** (a few seconds: news fetching + AI call), that change can be overwritten. Fine for a prototype; for
  production, store users in n8n Data Tables or Postgres (row-level updates).
- The AI only sees headlines and snippets (not the full articles), so summaries are short and can be wrong: the email says they are AI-written. One AI call is made per user per newsletter (cost: ~1-2k tokens).
- Locking an account after 5 failed logins protects passwords but lets someone annoy a victim for 15 minutes.
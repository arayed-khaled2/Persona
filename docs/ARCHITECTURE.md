# Architecture

```
Chat Trigger ─┐
              ├─> Settings ─> Is chat message? ─┬─ yes ─> Chat Handler ─> Has mail? ─┬─ yes ─> Send verification email ─> Reply
Every minute ─┘                                  │                                    └─ no ──────────────────────────────> Reply
                                                 └─ no ──> Find due users ─> Topic news ─> BBC ─> Guardian ─> TechCrunch ─> NPR
                                                                                                         └─> Select candidates ─> AI summarize ─> Compose newsletters ─> Send newsletter ─> Mark sent
Unsubscribe link (webhook) ─> Unsubscribe ─> Show page
```

- **One workflow, one store.** n8n static data is per workflow, so chat, scheduler and unsubscribe live together and share it.
- **Settings node** is the single place for deployment values (sender, public URL); both triggers go through it.
- **Find due users emits nothing when nobody is due**, which stops the branch: feeds are fetched only when needed.
- **Code stays in `src/`.** n8n Code nodes cannot import files, so `tools/build.js` inlines `CONFIG + libs + node script`
  into each node. Tests run the *generated* code with a mocked n8n runtime, so what is tested is what is shipped.
- **Why n8n (keynote argument):** visual, auditable flow the client's team can edit without code; built-in scheduler,
  email, RSS and webhook nodes; free self-hosting (data stays on the client's server, useful for GDPR); the news logic is
  deterministic wherever it matters (delivery, dedup, links, security); the AI is limited to choosing stories and writing summaries, and the project still works if it is down.

## The AI part (3 nodes)

1. **Select candidates** (code): keyword score, freshness, no repeats, every topic covered -> top 2x stories per due user + builds the prompt. No personal data inside.
2. **AI summarize** (HTTP Request, OpenAI-compatible, `onError: continue`): returns JSON `{"selected":[{"id","summary"}]}`.
3. **Compose newsletters** (code): validates the answer; if valid -> AI picks + summaries, otherwise -> keyword ranking. Then builds the HTML.

Why this design: the LLM does only what it is good at (relevance + wording); delivery, dedup, links and security stay deterministic.
It *fails open* (no AI = still a newsletter), costs one call per newsletter, and the model never sees e-mail addresses.

## Adding a feature safely

Add a `case` in `src/lib/commands.js` after the authentication check, use only `user` (the session's account), validate
input, add a test in `tests/run.js`, run `npm test`, re-import `workflows/persona.json`.
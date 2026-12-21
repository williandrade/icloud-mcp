# Fork rules: williandrade/icloud-mcp

Read this file before you change code, Git state or the deployment. These rules apply to every agent (Claude, ChatGPT/Codex and others). They take precedence over `CLAUDE.md`, `CONTRIBUTING.md` and other upstream documents when they conflict.

## Premise

This repository is a personal fork of [MrGo2/icloud-mcp](https://github.com/MrGo2/icloud-mcp).

- Keep the fork current with upstream.
- Keep the fork-only changes as a small set of commits on top of upstream.
- **Never send fork-only changes to upstream.** Do not push to upstream. Do not open pull requests, issues or comments on upstream with these changes, unless the owner explicitly asks for that exact action.

## Remotes and branches

| Name | Points to | Use |
|---|---|---|
| `origin` | `https://github.com/williandrade/icloud-mcp.git` | Push target. The only remote you push to. |
| `upstream` | `https://github.com/MrGo2/icloud-mcp.git` | Fetch only. Set the push URL to `DISABLED`. |

| Branch | Content | Rule |
|---|---|---|
| `main` | An exact mirror of `upstream/main`. | Do not commit to it. Update it only by fast-forward. |
| `custom` | `main` plus the fork-only commits. | Deploy from this branch. Rebase it on `main`. |

Set up a new clone:

```sh
git clone https://github.com/williandrade/icloud-mcp.git
cd icloud-mcp
git remote add upstream https://github.com/MrGo2/icloud-mcp.git
git remote set-url --push upstream DISABLED
git switch custom
```

## Sync with upstream

```sh
git fetch upstream
git switch main
git merge --ff-only upstream/main      # stop if this is not a fast-forward
git push origin main
git switch custom
git rebase main                        # resolve conflicts in the fork-only files
pnpm install --frozen-lockfile
pnpm test
node --test 'test/fork/*.test.js'
git push --force-with-lease origin custom
```

- Rebase `custom`. Do not merge upstream into it. The fork-only commits must stay on top and stay easy to read.
- Get the owner's approval before a force-push to `custom`.
- Read the upstream `CHANGELOG.md` for breaking changes (for example, the Node.js version) before you deploy.

## Fork-only changes

Keep this list current. Keep each change in fork-only files where possible, and keep upstream edits to the smallest number of lines.

| Change | Files | Why |
|---|---|---|
| Send CLOUD mail through Nylas when `NYLAS_GRANT_ID` is set | `email/nylas-client.js`, `email/outbound.js`, one line in `email/index.js`, one line in `email/compose.js` | The deployment host blocks outbound SMTP (ports 465 and 587). |
| Fork rules for agents | `AGENTS.md`, `.claude/CLAUDE.md` | Keeps this premise for every agent. |
| Tests for the fork-only code | `test/fork/` | Run with `node --test 'test/fork/*.test.js'`. |

Known limits of the Nylas sender: it rejects attachments and threaded replies (`reply-email` in CLOUD mode) instead of sending a different message. `save-draft` uses IMAP and is not affected.

## Deployment

- Host: `root@170.64.146.49`, systemd unit `icloud-mcp.service`, code in `/home/icloud-mcp/app/src`, exposed through Cloudflare Tunnel.
- Configuration and credentials stay on the host: `/home/icloud-mcp/config/icloud.env` and the unit drop-in `20-nylas-send.conf`. Never commit credentials, grant IDs or API keys. This fork is public.
- Do not set `READ_ONLY=true`. It hides the tools that move, delete or send mail.
- Upstream 3.x requires Node.js 24 or later.
- Get the owner's approval before you change the host, restart the service, or push to `origin`.

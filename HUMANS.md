# Human Preferences (`simple-ai-translate`)

Working preferences for humans collaborating with coding agents in this repository.

## Communication

- Keep responses concise and evidence-backed: cite commit SHAs, measured timings, bundle sizes, and exact file paths.
- Keep `docs/STATUS.md` factual; never claim a capability done without passing tests and gate output.

## Workflow

- Work directly on `dev` (no feature branches for routine work). Commit each coherent green change sequentially with explicit `git add <paths>`.
- Preserve concurrent edits from other agents: never `git stash`, `git reset --hard`, `git checkout --`, or `git add -A`/`.`.
- No local pre-commit hooks (`lefthook` omitted intentionally); rely on `.claude/settings.json` post-edit formatting (`oxfmt`), targeted `bun run check:files <paths>`, and parallel CI.
- For isolated parallel worktrees on netcup, use `git twig new --detach /srv/cache/worktrees/simple-ai-translate/<task> HEAD` and `bun run setup:worktree` (XFS reflink `node_modules`).

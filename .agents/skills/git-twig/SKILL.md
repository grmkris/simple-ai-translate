---
name: git-twig
description: Create and manage linked Git worktrees with git twig and XFS CoW node_modules seeding on netcup. Use when a task needs an isolated checkout or branch.
---

# git twig

Use `git twig new` in place of `git worktree add`. On netcup, `/home` is `ext4` while `/srv/cache` is `xfs` with `reflink=1`. Always place linked worktrees under `/srv/cache/worktrees/simple-ai-translate/<task>`:

```sh
git twig new --detach /srv/cache/worktrees/simple-ai-translate/<task> HEAD
cd /srv/cache/worktrees/simple-ai-translate/<task>
bun run setup:worktree
```

- `bun run setup:worktree` seeds `node_modules` from `/srv/cache/worktrees/simple-ai-translate/_base/<lockhash>` via XFS `cp -a --reflink=auto` (~1 s, zero duplicate GB).
- Clean merged, clean, unlocked worktrees with `bun run prune:worktrees` (dry-run by default; pass `--apply` to remove).
- Never force-remove dirty, locked, or unmerged worktrees, and never reuse another agent's worktree unless ownership is confirmed.

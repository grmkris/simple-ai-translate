# Provenance

The original eight rules and their shared helpers come from Dillon Mulroy's
[dmmulroy/anti-slop](https://github.com/dmmulroy/anti-slop) at commit
[`c44ef22ca116d0ba62a3ff663a0bd13a3f3fa40b`](https://github.com/dmmulroy/anti-slop/commit/c44ef22ca116d0ba62a3ff663a0bd13a3f3fa40b)
(2026-09-10, package `oxlint-plugin-anti-slop` 0.1.2), via
[Goblin `grmkris/goblin` at `6faab2e6`](https://github.com/grmkris/goblin/commit/6faab2e6)
(`tools/oxlint/anti-slop`). These files were reformatted to the repository's oxfmt style (single quotes, no
semicolons, two-space indent) and are otherwise unchanged from upstream; the two `index.ts` files list only the kept
rules.

`prefer-tagged-error-handling` is copied byte-identical from Kyle Mistele's fork
[K-Mistele/anti-slop](https://github.com/K-Mistele/anti-slop) at commit
[`b7c1619b4d51b4815e89ba3700a975a6ec54b8c3`](https://github.com/K-Mistele/anti-slop/commit/b7c1619b4d51b4815e89ba3700a975a6ec54b8c3),
`src/effect/rules/prefer-tagged-error-handling.ts`. It uses the existing `effect/shared/tagged-values.ts` helper.

Both sources use the same MIT license (`LICENSE`, Copyright (c) 2026 Dillon Mulroy). The upstream model is
"copy `src/` into your repository"; there is no npm release.

- Trimmed 2026-10-04 to the rules `oxlint.config.ts` enables and the shared helpers they import.
- Not copied: `scripts/`, `skills/`, `package.json`, the lockfile and the tests.
- Upstream builds against `@oxlint/plugins` 1.78.0; here it runs on the repository's pin (see the root `package.json`).
- Ignored by oxlint, oxfmt, knip and jscpd and excluded from `tsconfig.json`: it is upstream code.

Update: review the upstream diff at a specific commit, copy the kept rules again and refresh the hashes below.

## SHA-256 of the copied files

```
65aaf565645c485d66266e3b56e0a0cf462c8fc33d684f6908f0c723b4ebee92  ./effect/index.ts
a0a1a5ff161d064d2da4f7fb10a88384410090a960526f3e9489aa124a1f8d0c  ./effect/rules/no-manual-effect-error-tag.ts
c3f0f7165bbffbea1e2b35aaf7cfcf87ff5345bcd3b71aec4a0d54bc5ac27610  ./effect/rules/no-manual-tag-comparison.ts
d4c8de2f03667200cf559ae8fda6921094e75f80bcbf15c4ee8f1d46e6eb9ac2  ./effect/rules/prefer-tagged-error-handling.ts
4087e3aca32338baad1bd0dfcb2beee3d5b75d7e5ac01dfae6a71770456b8641  ./effect/shared/tagged-values.ts
9ec2a7c3821dabe7b4fc72a97b1e19be9c87ca985c50cc34ce5bd6e83cee318e  ./index.ts
10ed33bf340d6d63dc0633dfc917a346b369b6aa41fe20734aefc6a3fb75ba17  ./LICENSE
2e8ccab70026ff37fd78c9224367b429b5158494130da4395d8ba6e7e779d4d1  ./rules/no-chained-type-assertions.ts
4c7a614ef6ac77b09a9d6147c9afec19780187fe2a6a1a89da150d8e736f9280  ./rules/no-module-mocking.ts
2359825b1cb430a0f0b08f43bd2d2879156a3acd806cee8d8686d111f4f1d1ce  ./rules/no-reflect-apply.ts
6de3ab9e7e66e3d0636aabf6384efe91372812c958e5450e359d530013d8ceb7  ./rules/no-reflect-get.ts
9b6e4f136a5cb5fa47d96868ef018acf76e48793686c6779b478a87969b0fd0c  ./rules/no-widen-then-assert.ts
e560c004b1baf3de6471db785e477090ebbd5a409ab63122aaf5faa21938b074  ./rules/require-safety-comment-for-type-assertion.ts
55cbb8c69716f427108001fa56061b7c4d2913718a83fb40f2ac40bac61f41b0  ./shared/reflect-method.ts
461f1c2ca5d55b63cb52573994e6be53b8dc9516899f39426963c786aab3aa9b  ./shared/scope.ts
```

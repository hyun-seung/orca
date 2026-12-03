# Independent review — workspace-grid upstream reconciliation

Date: 2026-12-04 (Asia/Seoul). Reviewer: a separate native Codex agent, independent of the implementation and test execution owner.

## Verdict and scope

**PASS for the conflict-resolution patch at final commit `f7d8ac390341d68595bed0b02d899dd1020817a8`, against pinned upstream `60f0d45851bd1ec1c630dc151082478f205988b6`. No confirmed blocking findings.** The reviewed local reconciliation is ready to offer to the feature author. This does not approve the entire original grid PR, all incoming upstream changes, or the separate restoration/orientation contributions. It does not authorize publication or claim compatibility with any later remote-main revision.

The initial reconciliation `6a088b246fc7dc862cb140c10ce18010854cbd42` was separately reviewed and passed against upstream `1aebcf3026a3457510f7a3e8ca48ee27dfdd1a29`. The subsequent upstream merge and refreshed validation are now complete; the earlier pending status is superseded by this final verdict. Initial app evidence is preserved under `initial-app-evidence/` and is not confused with the refreshed captures.

## Exact reviewed snapshot

- Final merge parents, independently read from Git: initial reconciliation `6a088b246fc7dc862cb140c10ce18010854cbd42` and upstream `60f0d45851bd1ec1c630dc151082478f205988b6`.
- The initial reconciliation's parents are author feature head `ad66d35b9e924cc8bf6c147a3df566b1ea45e196` and upstream `1aebcf3026a3457510f7a3e8ca48ee27dfdd1a29`. Its original automatic merge tree is `6d625a41d8d63bbbee7b647d7c8ef6492b67f836`; exactly eight paths differ between that tree and `6a088b2`. That tree is historical provenance, not the automatic tree for the later merge.
- Independently read all eight manually resolved files from the final commit with `git show`: **8/8 SHA256 values and Git blob IDs match** `source-provenance-refreshed.json` and the reviewed working-tree bytes. HEAD matched the final commit and the working tree was clean at the final check.
- Independently compared the 46 contribution paths relative to the respective upstream bases: the path list and every committed blob are identical between the initial and final reconciliations. The added upstream merge therefore does not change the previously reviewed contribution's code. This is not a review of all unrelated upstream changes.
- The repository gate cache was recomputed read-only, without running checks, using Node `v24.22.3` and base `60f0d45851bd1ec1c630dc151082478f205988b6`. Actual and cached hash both equal `507a9670c8987d3a864559b7d10d18eecc085867c4338fb515c3e5c64d7b0c25`. It covers 46 changed paths relative to that base, plus the gate's hashed configuration inputs.
- The refreshed app proof SHA256 independently matches the pre/post-build provenance: `76385bfe0e7edc8543fcb6e9ad789de957aede993a4158b1ac977d5e6da82ac7`.
- Restoration commit `df3833fa77ccd7757cb3493fcefce2a6b59b5db2` and orientation commit `4688053f450f4eb96031c849b123a47884abecef` remain separate. Their non-inclusion was independently checked for the initial merge; all contribution paths remain identical in the final merge. No test result here revalidates either separate contribution.

## Code and contract assessment

The integration keeps the upstream window-level Native Chat host and its persistent surface-slot allocator. It extends the selector to visible workspaces instead of reinstating a second per-workspace structured-chat host.

`native-chat-surface-entries.ts:195–212` builds the visible workspace set and adds a pending handoff only when absent. This prevents duplicate entries when a handoff is already in the grid. Visible nonfocused entries remain active for painting and effects; `isWorktreeFocused` separately identifies the keyboard-owning workspace. The per-workspace selected split still controls dimming, while `NativeChatSurfaceHost.tsx:85` requires both split and workspace focus for NativeChatView keyboard behavior.

`NativeChatSurfaceHost.tsx:37–44` activates the owning workspace before focusing its group. This is necessary because the host is outside the cell frame's event ancestry and the store's group-focus action does not itself activate an inactive workspace. The existing RetainedPaneHost pointer/focus handlers and group anchors are retained.

The selector compares keyed tabs/groups/active-group references for every visible workspace and separate handoff, preserves tab-index hints, includes the new focus field in entry equality, and aggregates legacy owner-input requirements across all selected entries. Unstamped tabs continue to use the complete existing owner-input snapshot/equality contract, including selected runtime host changes. Unknown owner results remain skipped without losing the cache invalidation dependency.

The slot allocator's implementation is unchanged; its type adds only the optional focus field. Group affinity, cross-workspace reuse, handoff promotion, and same-tab host-change remount semantics remain intact. Per-workspace overlays preserve visible-only structured selection, window-host delegation, closed-tab tracking and room rendering. The updated `conversationKey` lifetime API is used. The locale resolution adds the original grid strings to upstream English content without dropping upstream entries.

No confirmed code finding requires correction. No additional product/design decision is required for this bounded reconciliation. Small per-publication workspace descriptor allocations are bounded by the grid size and do not violate the zero-tab-traversal contract; they are not a blocking performance finding.

## Evidence evaluated

| Evidence | Observed result | What it supports |
| --- | --- | --- |
| `changed-gate-refreshed.log` | 41/41 passed, 126.4 s, base `60f0d45851` | Repository-selected checks, typechecks, unit tests and ratchets on the exact cached source |
| `perf-contracts-final.log` | 2 files, 10/10 tests passed, 8.48 s | Selector/slot performance contracts; reused because the tested files and contribution code are unchanged |
| `negative-control.log` and JSON | Upstream selector fails expected six-entry assertion with one entry; exit 1 | Regression evidence discriminates the missing multi-workspace behavior; candidate Host restoration hash matches |
| `app-refreshed-build-and-flow.log` | Fresh Electron and bundled CLI build; external E2E 1/1 passed, 34.4 s including build, 11.8 s test | Real hidden app integration through actual Native Chat routing with synthetic provider subprocesses |
| `official-grid-refreshed.log` | 2/2 passed, 6.5 s; refreshed build reused | Existing official grid cases |
| `process-cleanup-refreshed.json` | Seven known provider/PTY PIDs absent | Recorded cleanup of the fixture's known subprocesses |

I read the external fixture, restart fixture, proof JSON and both raw screenshots, rather than treating a success summary as sufficient. The new selector case creates six workspaces with 1,000 tabs each, performs 200 unrelated publications including fresh equal ID arrays, expects zero tab visits, moves focus, and verifies an already-visible handoff appears once. Existing tests cover ordinary selection, legacy host changes, slot affinity and handoff/host transitions. The final rerun includes the fixture cast and braces required by the gate.

The external app fixture uses isolated temporary HOME/user-data directories and synthetic repositories. Chats are created through the actual runtime API and exchange protocol traffic with the repository provider stub; no live model service is claimed. It checks two visible chat rectangles against their respective cell bounds, ten alternating editor clicks with sidebar `aria-current` and actual DOM focus assertions, and connected identity of both original editor nodes. Separate drafts remain intact, scroll position 120 remains within 3 pixels during the focus sequence, and full PTY inventory/provider launches remain unchanged. Removal/re-addition checks both chats and drafts again. An actual close/relaunch with the same isolated profile retains both transcripts and drafts and the exact PTY session ID, PID **35031**, pane key and incarnation. Six visible chats are then checked and captured at 1920×1080. The final BrowserWindow visibility assertion is false. Screenshots at 1680×1000 and 1920×1080 show both/six actual chat surfaces in their cells with no observed overlap or missing chat.

For the refreshed run, `source-provenance-refreshed.json` records the eight source hashes before the fresh build, rechecks them after the app run, and binds the resulting proof JSON by hash. I independently verified those hashes against final committed bytes and read the fresh Electron/CLI build log. Both refreshed raw PNGs were inspected. This supersedes the initial run's post-build-only provenance limitation. Execution remains the primary agent's work; I did not run or independently observe the test process in real time.

## Acceptance and limits

| Criterion | Verdict | Basis |
| --- | --- | --- |
| Preserve upstream single-host behavior while restoring visible grid chats | Pass | Source contracts, discriminating negative control, actual two/six-chat app evidence |
| Preserve focus ownership, state and live sessions across observed transitions | Pass | Focus/sidebar assertions, editor identity, drafts/scroll, provider/PTY equality and restart |
| Preserve relevant cache, ownership, slot and handoff contracts | Pass | Independent code review, final performance tests and existing tests |
| Exact reviewed source passes required repository checks | Pass | 41-check log and independently matching cache hash/commit bytes |
| Reconciliation with pinned upstream `60f0d45851` | Pass | Final commit identity, unchanged contribution blobs, refreshed gate and fresh-build app evidence |

Remote-host/folder-workspace execution, mobile/web fallback geometry, Windows/Linux chrome, real provider behavior, foreground native OS focus, keyboard-only grid navigation and interactive pending-creation handoff were not exercised by this app fixture. Their relevant routing/identity code was considered, but this report does not claim runtime coverage. The known separate restored-tab defect was not a required fix here and the fixture's deliberately selected terminal is not evidence that this defect has been fixed.

The primary agent’s final-tip separate-contribution preview records one three-way conflict for PR #2 in `terminal-cold-activation.ts`; PR #3's three-way preview is clean. These are author/planning information, not failures of this merge, and are not substitutes for later validation if those patches are combined. The author still decides whether to adopt this local reconciliation and how to update the separate contributions. No new code blocker was found in that decision boundary.

## Reviewer activity

Own work: independent code/design review, read-only Git/hash/cache consistency diagnostics, test/evidence review, and inspection of two raw app screenshots. Reused work: the primary agent's app builds, test executions, negative control and cleanup record. I did not run tests, build or launch Orca, modify product/test files, change branches, publish, push or alter installed/live Orca. Only this report was written.

>> ai-workflow (v.0.1.2) : independent verifier · pinned merge snapshot passed; final f7d8ac3 / upstream 60f0d45851 snapshot passed; no claim about later main; no formal Controller completion claimed

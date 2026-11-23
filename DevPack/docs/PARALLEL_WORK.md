# Four-chat workflow — batch 6

Read canonical MAIN coordination/BATCH_6.md, BATCH_6_PLAN.json, BATCH_6_INTERFACES.md, BATCH_6_SETUP.md and ACTIVE_WORK.md. Accepted batch5 code is their baseline. T025/A sabotage, T026/B transport feedback, T027/C props, T028/D reconnect + coordination.

Start D first, then all four may develop owned modules concurrently. Each chat uses its own absolute .worktrees/Txxx/DevPack cwd, branch and node_modules. One VS Code window does not bind a chat to a folder. Verify actual Git state and accepted ancestry. No copying uncommitted sibling code; final assembly needs reviewed integration.

D alone updates canonical main tracking and records exact new leases/compatibility decisions. Pregranted scopes need no new approval. Routine messages and replies are authorized by launch prompts; verify identities. File mailboxes are fallback and cannot wake idle chats. Tool-level permissions remain enforced.

Use batch6/run-browser.sh for all browser/check-smoke gates. It shares the existing global running-process lock. No future reservations or killing others' processes. Interactive launchers use assigned ports with process-scoped URLs; no persistent client env overrides. Fixed-port acceptance runners remain serialized.

Worker code stays uncommitted and in_review until a later user-authorized integration. Root's completed integration/setup grant is scoped. Historical batch5 workflow is archived under coordination/archive/.

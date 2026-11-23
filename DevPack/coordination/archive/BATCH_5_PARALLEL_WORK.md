# Four-chat workflow — batch 5

Accepted T020 code: `512a520e8ae33bbce4f3afd8244742b788d3833f`. Current plan: coordination/BATCH_5.md,
BATCH_5_PLAN.json, BATCH_5_SETUP.md and ACTIVE_WORK.md in canonical MAIN.
T021/A vehicles; T022/B prediction; T023/C riding animation; T024/D touch+coordination.
Start D first, then all four can develop their owned modules concurrently. Final
cross-task assembly requires sequential reviewed integration; do not copy uncommitted
work. Dependency/checkpoint/capture boundaries are described in the plan and prompts.

Each chat uses its own absolute .worktrees/Txxx/DevPack cwd, branch and node_modules.
One VS Code window does not bind chats to folders. Verify actual root/branch/HEAD/status.
Only D updates canonical main tracking. Exact pregranted scopes need no new approval;
new shared changes require a recorded exclusive lease plus compatibility review.
User-pasted launch prompts authorize routine messages/replies. File mailboxes are
fallback only and cannot wake idle chats. Actual permissions remain tool-enforced.

Use batch5/run-browser.sh for all Chrome gates and check smoke; this shares the
same running-process lock as batch4. Never reserve slots in advance or kill other
processes. Interactive launchers use own ports; acceptance retains fixed legacy ports.
No client .env URL overrides. Worker code stays uncommitted and in_review until the
user authorizes integration. Root's completed integration/setup grant is scoped.

Historical batch4 workflow is archived under coordination/archive/.

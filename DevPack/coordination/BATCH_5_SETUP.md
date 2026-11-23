# Batch 5 setup — 23 November 2026

State: ready. T020 accepted after 448-test check and full browser exit0; see integration/T020.md. Four trees created at `512a520e8ae33bbce4f3afd8244742b788d3833f`; locked dependencies
installed offline in each separate node_modules. npm ls --all passed and esbuild
0.28.2 runs; workspace links resolve within their own worktree. No lockfile changed.
Old worktrees and main were preserved. npm's esbuild/msgpackr install-script warnings
remain expected; no script policy or package versions changed.

From two terminals, launch the matching task (replace T021 with T022/T023/T024):

```sh
bash /home/umar/Downloads/StopThatGuy/.worktrees/coordination/batch5/T021/dev-server.sh
bash /home/umar/Downloads/StopThatGuy/.worktrees/coordination/batch5/T021/dev-client.sh
```

Open http://127.0.0.1:5221/ (5222/5223/5224 for other tasks). These start the current
integrated game; next task features do not exist until implemented. Launchers supply
VITE_SERVER_URL only to that dev process. No persistent client env overrides can
silently redirect the fixed 2620 browser acceptance server. Keep test gates serialized.

Main and T021–T024 are configured in StopThatGuy.code-workspace, one VS Code window.
Full prompts are in canonical main coordination/prompts/T021.md through T024.md.
Paste the matching short launcher OR the full file, not both. Start D then A/B/C.
Setup does not create or start chats. Actual chat IDs must be registered at launch.

Setup closeout: no overlapping leases; launch scripts passed bash syntax checks; all workspace paths exist. Main board/ACTIVE_WORK/registry match the plan. Worktree installation logs are /tmp/stopthatguy-T021-install.log through T024-install.log. Setup commit includes these records; new clean worktrees receive it by fast-forward, with code baseline unchanged.

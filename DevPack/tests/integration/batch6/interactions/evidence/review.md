Independent review: existing read-only reviewer /root/t014_review.

Closed findings:
- Competing/full copy could outlive ownership/seat facts. Feedback now rechecks
  the saved target independently of local cue availability. Regression releases
  the winner and removes all local cues before asserting the old claim clears.
- Reconnect with a retained chase but null live phase exposed a nonfunctional
  Menu. Both Menu click and Escape now use the retained scene phase.

The reviewer verified these fixes by source inspection and found no additional
serious authority or RiderAnimation lifecycle issue. It did not rerun tests,
builds or browsers. The implementation owner ran the reported checks.

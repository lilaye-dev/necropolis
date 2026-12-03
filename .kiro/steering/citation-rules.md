# Citation rules (non-negotiable)
1. The LLM only sees retrieved commits.
2. Every answer must return the SHAs it used.
3. server/verify.js checks each SHA against the retrieved set. Unverified SHAs are dropped.
4. If no SHA verifies, return the "history doesn't say" message. Never show an unverified claim.

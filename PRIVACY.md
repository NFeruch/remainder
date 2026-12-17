# Remainder privacy policy

Last updated: December 17, 2026

Remainder helps users estimate visible ChatGPT conversation length and transfer context between chats. It has no developer-operated backend, analytics, advertising, or telemetry.

## Data handling

Remainder reads visible ChatGPT messages to estimate their length and identify messages. Chrome local extension storage retains conversation paths, message identifiers, roles, estimated token counts, preferences and interface state. Full transcripts are not saved in the persistent extension ledger. Remainder observes send actions locally to support optional automatic handoffs.

During a handoff, a generated summary or retrieval prompt (which may contain conversation content, a chat title or URL) is temporarily stored in ChatGPT-origin session storage to survive navigation. Scripts on that origin may access it. Pending records are cleared on completion or cancellation, and stale records are discarded when resumed. Users may explicitly copy a recovery prompt to their clipboard.

## Sharing and transmission

Remainder does not send data to its developer or an independent server. Summary mode can submit a summary request through ChatGPT itself when initiated by the user or enabled through optional automatic mode. ChatGPT processes that request under [OpenAI's privacy policy](https://openai.com/policies/privacy-policy/) and the user's ChatGPT settings. A transferred summary or retrieval prompt is inserted into a new conversation as a draft; Remainder does not automatically submit that draft. If the user sends it, ChatGPT receives its contents. Conversation content can include sensitive information supplied by the user.

## Permissions and controls

Access to chatgpt.com is necessary to read visible conversation content and operate the handoff interface. The storage permission retains local settings and tracking state. Automatic mode is optional and requires confirmation. Users can disable or uninstall Remainder to stop processing. Uninstalling removes extension-local storage; closing the relevant tab clears its session storage. Remainder does not delete conversations held by ChatGPT.

## Limited use

Remainder uses data solely for its stated context management and handoff purpose. It does not sell user data, use it for advertising or lending decisions, or provide it to data brokers. Remainder's use of user data adheres to the Chrome Web Store User Data Policy, including the Limited Use requirements.

## Contact

Questions or privacy concerns: https://github.com/NFeruch/remainder/issues (do not post sensitive conversation content publicly).

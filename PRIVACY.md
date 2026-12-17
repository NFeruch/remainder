# Remainder privacy policy

Remainder reads visible ChatGPT conversation text to estimate context length and facilitate conversation handoffs. It has no developer-operated backend, analytics, advertising, or independent external network requests. It does not sell user data.

Chrome local extension storage retains conversation and message identifiers, roles, estimated counts and preferences, not full transcripts. During a handoff, the generated prompt is temporarily stored in ChatGPT-origin session storage to survive navigation; scripts on that origin may access it. Pending records are cleared on completion or cancellation and stale records are discarded when resumed.

Summary requests are sent through ChatGPT itself, subject to OpenAI's privacy policy and the user's ChatGPT settings. The new conversation draft is not automatically submitted. Users can remove local extension data by uninstalling the extension; closing the tab clears its session storage. Automatic mode is optional.

Access to chatgpt.com is required to read the visible conversation and operate the handoff interface. The storage permission is required to retain preferences and observed counts. Data is used only to provide these features.

Questions or privacy concerns: https://github.com/NFeruch/remainder/issues (do not post sensitive conversation content publicly).

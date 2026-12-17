# Remainder

**Carry over what matters.**

[![CI](https://github.com/NFeruch/remainder/actions/workflows/ci.yml/badge.svg)](https://github.com/NFeruch/remainder/actions/workflows/ci.yml)

Remainder is a free, open-source Chrome extension that helps you monitor conversation length on ChatGPT and start a fresh chat without losing important context.

It estimates visible conversation text locally, suggests when to start fresh, and can prepare a continuation prompt tailored to your conversation. There is no backend, account, API key, or subscription.

## How it works

```mermaid
flowchart LR
    A["Current conversation"] --> B["Estimate visible context"]
    B --> C["Prepare a tailored handoff"]
    C --> D["Fresh conversation"]
    D --> E["Review and send"]
    classDef accent fill:#007BA7,stroke:#007BA7,color:#fff
    class C,D accent
```

Start fresh when you choose, with the relevant context already drafted. Your original conversation stays intact.

## Features

- **Context meter:** Track estimated tokens and messages with a compact, draggable panel. Minimize it to a progress ring next to Share.
- **Reset thresholds:** Sail (10k), Cruise (20k, default), and Voyage (30k), or choose a custom threshold.
- **New chat:** Open a fresh conversation with a retrieval prompt drafted for you.
- **Paste summary prompt:** Ask ChatGPT to write a continuation prompt in your own voice. Review and send it yourself.
- **Summarize and transfer:** Request a tailored handoff, wait for the answer, and draft it in a new conversation. The new draft is never submitted automatically.
- **Local persistence:** Keep observed counts and preferences across refreshes and tabs.
- **Optional automation:** Suggested mode is the default; manual and automatic modes are available in settings.

## Install

1. Download this repository using **Code → Download ZIP** and extract it.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode**.
4. Select **Load unpacked**, then choose the extracted folder containing `manifest.json`.
5. Open or refresh [ChatGPT](https://chatgpt.com/).

To update an existing unpacked installation, replace its files in the same directory and select **Reload** in Chrome. Refresh ChatGPT. Do not remove the existing extension if you want to preserve its stored history.

Remainder is currently distributed as an unpacked extension, not through the Chrome Web Store.

## Privacy and behavior

Remainder requires access to `https://chatgpt.com/*` and Chrome's local extension storage. It makes no independent external network requests and uses no analytics.

- The ledger stores conversation IDs, message IDs/aliases, roles, estimated token counts, and hide preferences locally, not full conversation transcripts.
- For a handoff, the extension reads the visible response and temporarily places the resulting prompt in the ChatGPT origin's tab session storage to survive navigation. Scripts on that origin may access this storage. A pending handoff is cleared after completion or cancellation; stale records are discarded when resumed.
- Summary transfer sends a summary request through ChatGPT itself. The resulting summary may contain sensitive information from the original chat. Review it before sending the new draft.
- Automatic mode is opt-in and only arms after a trusted user send in an active tab. Drafts, attachments, or active responses block transfers. Original conversations are not deleted or archived.

## Limitations

The token count is an estimate of observed text, **not** a measurement of ChatGPT's actual context window, compute, usage allowance, hidden reasoning, or cached tokens. No reduction in usage allowance has been verified.

ChatGPT may virtualize the transcript, so an existing conversation may need to be scrolled once for Remainder to observe earlier messages. Edits, regenerations, and branches can lead to overcounting. Cross-chat retrieval is not guaranteed.

Remainder supports ordinary ChatGPT conversations, not Project or custom GPT routes. It depends on the ChatGPT interface, which may change and break selectors or handoffs. Live signed-in browser behavior remains unverified for this release; test both handoff modes in a disposable chat before enabling automatic mode.

## Development

No dependencies or build step are required for the extension. To run the automated tests (Node.js 18+):

```sh
node --test test.cjs
```

The suite covers token estimates, persistence, storage failures, navigation and selector fixtures, draft protection, and handoffs. It simulates the DOM and Chrome APIs rather than exercising a signed-in ChatGPT session.

An optional renderer smoke test is available via Python Playwright with Chromium installed:

```sh
python browser_test.py
```

Set `CHROMIUM_PATH` if needed. The renderer smoke test has not been verified for this release.

## License and attribution

MIT. See [LICENSE](LICENSE).

An independent implementation inspired by Andrew S. Winston's [ContextCoach](https://github.com/AndrewSWinston/context-coach). It is not a fork and contains no copied upstream code, according to the original project's development record.

Remainder is an independent project and is not affiliated with or endorsed by OpenAI.

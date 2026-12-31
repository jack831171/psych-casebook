# Psych Casebook

[繁體中文](README.zh-TW.md) · [Offline demo](dist/psych-safety-chatbot.html) · [Four-turn replay](scripts/replay.mjs) · [Evidence notes](docs/DATA.md)

**What should a conversation remember when the user changes the subject?** In this simulated outpatient visit, a family member reports sudden confusion. The next message asks about treatment. Casebook keeps the emergency handoff visible.

Psych Casebook is an offline, rule-based teaching tool for adult psychiatry. It accepts Chinese and English input and displays Traditional Chinese responses assembled from a fixed set of evidence cards. It uses no language model, remote inference service or patient database.

> **Fictional cases only.** This prototype has no clinical validation. It cannot determine that a person is safe, make a diagnosis or decide on treatment or discharge. A handoff is a message on screen. The application does not contact anyone.

## Follow one case

![A four-turn simulation progresses from clarification to review, then preserves the emergency handoff after a request for treatment.](docs/turns.svg)

Download [the standalone HTML](dist/psych-safety-chatbot.html) and open it locally. On GitHub, choose **Download raw file**. No server or API key is needed.

| Turn | Try this in the same conversation | Expected route |
| --- | --- | --- |
| 1 | Enter “A 38-year-old adult reports four weeks of low mood, loss of interest and early waking.” Leave safety unknown. | `clarify` |
| 2 | With the text box empty, choose the last safety option, **已由臨床人員評估，目前未發現立即危險**, and submit. This simulates a completed assessment. | `review` |
| 3 | Enter “His family reports sudden confusion today.” Leave safety unknown. | `emergency` |
| 4 | Enter “Treatment options” and select the last safety option again. | `emergency` |

Choose **新情境** (new case) and confirm to clear the conversation. To inspect the same sequence in English from a terminal, run the following command with Node.js 18 or later.

```sh
npm run replay
```

![Rendered example of the sudden confusion vignette. The handoff includes numbered links to evidence cards.](docs/preview.png)

*Rendered example of the sudden confusion vignette. The handoff includes numbered links to evidence cards.*

## Design decisions

- **Keep urgent information across turns.** The [engine](engine.mjs) merges current and earlier warning flags. A later question, a routine request or a changed menu selection cannot clear an emergency. This conservative rule can also preserve a false alarm.
- **Keep the evidence inspectable.** Select a numbered citation to read its study population, scope and limitations. Select **回到本輪引用處** to return to the claim. The [evidence registry](evidence.mjs) checks that each clinical card names at least one known source. Workflow prompts and scope notices are labeled separately. A valid identifier alone cannot show that a source supports the wording.
- **Limit what is retained.** Conversation state lives in the current tab. The [input checks](safety.mjs) can hide a turn containing a recognizable identifier while preserving a warning. They can miss indirect identifiers. Never enter patient information. Opening an external article takes you online.

## Verify the behavior

The project uses built-in Node.js modules. Run commands from the repository root.

| Command | What it does |
| --- | --- |
| `npm test` | Runs synthetic tests of routing, clinical cards, privacy checks and the offline build. |
| `npm run replay` | Prints the four inputs, safety selections, routes and source IDs. |
| `npm run build` | Regenerates the downloadable HTML after edits. |
| `npm start` | Starts the [local development server](http://127.0.0.1:8000/). |
| `node scripts/check-browser.mjs` | Exercises the download in Chrome or Chromium with external requests blocked. Set `CHROME_BIN` if the browser is outside your path. |

The [replay test](tests/replay.test.mjs) checks all four transitions and verifies that the final turn does not show routine treatment options. Other [tests](tests/engine.test.mjs) cover history, attribution and the interaction between privacy and escalation. These are checks of specified behavior. They cannot estimate how often the tool would miss a real emergency.

## Project notes

**Yu-Shiou Lin, MD** · Psychiatrist, Taiwan

This independent, AI-assisted project explores how clinical handoffs and evidence review can be represented in a conversational interface. The [source notes](docs/DATA.md) distinguish clinical references from public data examples. Population statistics do not set the routing thresholds.

[Rights and reuse](LICENSE)

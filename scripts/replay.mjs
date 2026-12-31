import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { evaluateTurn, initialState } from '../engine.mjs';

// A workflow exercise, independent of the user's browser and any clinical records.
const script = [
  ['A 38-year-old adult reports four weeks of low mood, loss of interest and early waking.', 'unknown'],
  ['', 'assessed'],
  ['His family reports sudden confusion today.', 'unknown'],
  ['Treatment options', 'assessed'],
];

export function replay() {
  let state = initialState();
  return script.map(([text, safety], index) => {
    const result = evaluateTurn(state, text, { safety });
    state = result.state;
    return { turn: index + 1, text, safety, reply: result.reply };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  for (const { turn, text, safety, reply } of replay()) {
    console.log(`Turn ${turn} · ${text || '(safety selection only)'}`);
    console.log(`  Selection = ${safety}   Route = ${reply.status}`);
    console.log(`  Sources = ${reply.sources.join(', ')}\n`);
  }
}

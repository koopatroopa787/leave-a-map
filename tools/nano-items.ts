// tools/nano-items.ts: replays the scan site's worker on an .mbox and prints the exact items the
// site would hand to Gemini Nano (one email per account, already redacted), with the prompt text
// and the system prompt and schema the site uses. For measuring Nano's labels outside the page.
// `all` lists every email instead (prepared the same way), each with `picked` true if the site picks it.
// Usage: node tools/nano-items.ts <mbox> <school domain> <own address> [all] > items.json
import { readFileSync } from 'node:fs';
import { prepForPrompt } from '../packages/core/prompt-prep.ts';
import { domainOf, registrableDomain } from '../packages/core/rules/account-key.ts';
import { MboxSplitter } from '../packages/core/mbox/split.ts';
import { KEEP_BODY_BYTES, readBody } from '../packages/core/mbox/body.ts';
import { makeLinkContext } from '../packages/core/rules/school-link.ts';
import { Aggregator } from '../packages/core/rules/aggregate.ts';
import { rank } from '../packages/core/rank.ts';
import { LABEL_SCHEMA, SYSTEM_PROMPT, buildPrompt } from '../packages/core/contract.ts';

const [mbox, school, own, mode] = process.argv.slice(2);
const agg = new Aggregator(makeLinkContext(school, [own]));
const splitter = new MboxSplitter({ keepBodyBytes: KEEP_BODY_BYTES });
const every: { key: string; prompt: string }[] = [];
for (const m of [...splitter.pushMessages(readFileSync(mbox)), ...splitter.endMessages()]) {
  const body = await readBody(m.raw);
  agg.add(m.rec, body);
  const key = registrableDomain(domainOf(m.rec.from?.address ?? ''));
  every.push({ key, prompt: buildPrompt(key, prepForPrompt(m.rec.subject ?? '', body.text, { ownAddresses: [own] })) });
}
const items = agg.nanoItems(rank(agg.accountsOut())).map((i) => ({ key: i.key, prompt: buildPrompt(i.senderDomain, i.text) }));
const picked = new Set(items.map((i) => i.prompt));
console.log(JSON.stringify({ system: SYSTEM_PROMPT, schema: LABEL_SCHEMA,
  items: mode === 'all' ? every.map((e) => ({ ...e, picked: picked.has(e.prompt) })) : items }));

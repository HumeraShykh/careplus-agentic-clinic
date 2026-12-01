/** RAG retriever: TF-IDF vectors + cosine similarity over the clinic knowledge base. Offline, deterministic. */
import { knowledgeBase, type KbDoc } from "../../src/data/kb/index.ts";

const STOP = new Set(
  "a an the is are was of to in on for and or with what when where how do does can i my me you your it this that be at by from ka ki ke hai hain kya ko se me mein main aur bhi please plz".split(" "),
);
export const tokenize = (text: string) => text.toLowerCase().split(/[^a-z0-9\u0600-\u06FF]+/).filter((t) => t.length > 1 && !STOP.has(t));

type Vec = Map<string, number>;
/** Admin-approved KB additions (from the feedback flywheel) are appended at runtime. */
export const customDocs: KbDoc[] = [];
let docs: { doc: KbDoc; tokens: string[] }[] = [];
let df = new Map<string, number>();
let docVecs: { doc: KbDoc; vec: Vec }[] = [];
const idf = (t: string) => Math.log((docs.length + 1) / ((df.get(t) ?? 0) + 1)) + 1;
function vectorize(tokens: string[]): Vec {
  const tf = new Map<string, number>();
  for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
  const v: Vec = new Map();
  for (const [t, c] of tf) v.set(t, (c / tokens.length) * idf(t));
  return v;
}
function cosine(a: Vec, b: Vec) {
  let dot = 0, na = 0, nb = 0;
  for (const [, x] of a) na += x * x;
  for (const [, y] of b) nb += y * y;
  for (const [t, x] of a) dot += x * (b.get(t) ?? 0);
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}
/** Re-index after a config change or a new KB entry. */
export function rebuildIndex() {
  docs = [...knowledgeBase, ...customDocs].map((d) => ({ doc: d, tokens: tokenize(`${d.title} ${d.title} ${d.text} ${d.keywords ?? ""}`) }));
  df = new Map();
  for (const { tokens } of docs) for (const t of new Set(tokens)) df.set(t, (df.get(t) ?? 0) + 1);
  docVecs = docs.map((d) => ({ doc: d.doc, vec: vectorize(d.tokens) }));
}
rebuildIndex();

export interface Hit { doc: KbDoc; score: number }
export function retrieve(query: string, k = 3): Hit[] {
  const q = vectorize(tokenize(query));
  return docVecs.map(({ doc, vec }) => ({ doc, score: Math.round(cosine(q, vec) * 1000) / 1000 })).sort((x, y) => y.score - x.score).slice(0, k);
}

/**
 * Lesson 2: plain vector search, no LLM yet.
 *
 *   npm run search -- "how do I create a dynamic route?"
 *   npm run search -- "is params async?" --version v15 --k 8
 *
 * Steps:
 *   1. Embed the question in QUERY mode (chunks were embedded in DOCUMENT mode).
 *   2. Ask pgvector for the k chunks whose embeddings point in the closest direction.
 *      `<=>` is cosine DISTANCE (0 = same direction), so similarity = 1 - distance.
 */
import 'dotenv/config';
import postgres from 'postgres';
import { embed } from 'ai';
import { embeddingModel, provider } from '../packages/ingest/src/embeddings.ts';

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args.splice(i, 2)[1] : undefined;
};
const version = flag('version') ?? null;
const k = Number(flag('k') ?? 5);
const question = args.join(' ').trim();
if (!question) {
  console.error('Usage: npm run search -- "your question" [--version v15] [--k 5]');
  process.exit(1);
}

const sql = postgres(process.env.DATABASE_URL!);

const t0 = Date.now();
const { embedding } = await embed({ model: embeddingModel('query'), value: question });
const t1 = Date.now();

const vec = JSON.stringify(embedding);
const rows = await sql`
  SELECT version, heading, url,
         1 - (embedding <=> ${vec}::vector) AS similarity,
         left(regexp_replace(content, '\\s+', ' ', 'g'), 220) AS preview
  FROM chunks
  WHERE ${version}::text IS NULL OR version = ${version}
  ORDER BY embedding <=> ${vec}::vector
  LIMIT ${k}`;
const t2 = Date.now();

console.log(`\nQ: ${question}${version ? `  [${version}]` : ''}`);
console.log(`provider=${provider}  embed=${t1 - t0}ms  search=${t2 - t1}ms\n`);
rows.forEach((r, i) => {
  console.log(`${i + 1}. ${Number(r.similarity).toFixed(3)}  [${r.version}] ${r.heading}`);
  console.log(`   ${r.url}`);
  console.log(`   ${r.preview}…\n`);
});
await sql.end();

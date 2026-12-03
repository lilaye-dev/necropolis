import express from 'express';
import { analyze } from './analyze.js';
import { verifyShas } from './verify.js';
const app = express();
app.use(express.json({ limit: '50kb' }));
app.use(express.static('public'));
const cache = new Map();
const STOP = new Set('the a an of to why is was how did what in on for and it this that do does who'.split(' '));
const MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';

app.post('/api/analyze', async (req, res) => {
  try {
    const url = String(req.body.repoUrl || '').trim().replace(/\.git$/, '').replace(/\/$/, '');
    if (!cache.has(url)) cache.set(url, await analyze(url));
    res.json({ id: url, ...cache.get(url) });
  } catch (e) {
    res.status(400).json({ error: String(e.message).slice(0, 200) });
  }
});

function retrieve(data, q, file) {
  const terms = q.toLowerCase().split(/\W+/).filter((t) => t && !STOP.has(t));
  return data.commits
    .map((c) => {
      let s = 0;
      const hay = (c.msg + ' ' + c.files.join(' ')).toLowerCase();
      terms.forEach((t) => { if (hay.includes(t)) s += 2; });
      if (file && c.files.includes(file)) s += 5;
      return { c, s };
    })
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || b.c.date - a.c.date)
    .slice(0, 14)
    .map((x) => x.c);
}

app.post('/api/ask', async (req, res) => {
  try {
    const { id, question, file, simple } = req.body;
    const data = cache.get(id);
    if (!data) return res.status(400).json({ error: 'Analyze a repo first.' });
    const q = String(question || '');
    const hits = retrieve(data, q || file || '', file);
    if (!hits.length) return res.json({ answer: "The history doesn't say. No commits matched that question.", citations: [] });
    const ctx = hits.map((c) => `${c.sha.slice(0, 8)} | ${c.author} | ${new Date(c.date).toISOString().slice(0, 10)} | ${c.msg} | files: ${c.files.slice(0, 4).join(', ')}`).join('\n');
    const sys = `You are the Archivist, a calm guide to a code repository's history. Answer ONLY from the commits provided. Never invent reasons. If commits show what changed but not why, say so. ${simple ? 'Explain simply for a newcomer, no jargon.' : ''} Reply as JSON: {"answer": string (max 120 words), "shas": [8-char shas you relied on]}.`;
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: sys },
          { role: 'user', content: `Question: ${q || 'Give a briefing on ' + file}\n\nCommits:\n${ctx}` },
        ],
      }),
    });
    if (!r.ok) {
      const detail = (await r.text()).slice(0, 150);
      throw new Error(`LLM request failed (${r.status}) ${detail}`);
    }
    const j = JSON.parse((await r.json()).choices[0].message.content);
    const ok = verifyShas(j.shas, hits.map((c) => c.sha));
    if (!ok.length) return res.json({ answer: "The history doesn't say clearly. No verifiable commits support an answer.", citations: [] });
    const citations = ok.map((s) => { const c = hits.find((h) => h.sha === s); return { sha: s, msg: c.msg, author: c.author, date: c.date }; });
    res.json({ answer: String(j.answer), citations });
  } catch (e) {
    res.status(500).json({ error: String(e.message).slice(0, 300) });
  }
});

app.listen(process.env.PORT || 3000, () => console.log('Necropolis up'));
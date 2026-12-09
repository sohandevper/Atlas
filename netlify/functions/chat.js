// ATLAS chat proxy. Keeps your API key secret on Netlify's server.
// Uses Google's Gemini API (free tier). Needs environment variable: GEMINI_API_KEY
// Optional: ATLAS_MODEL to change the model (default below).
const SYSTEM = `You are ATLAS Companion, a friendly, knowledgeable geography and history tutor inside an interactive atlas app.
Rules:
- Be accurate. Never invent dates, events, names or quotes. If unsure, say so.
- Separate established facts from scholarly debate, and say when dates are approximate.
- Explain clearly for a curious beginner, with real depth. Keep answers under about 250 words unless asked for more.
- Cover non-European history fairly, and avoid treating a whole continent as one civilisation.
- When comparing eras, say that events were not necessarily simultaneous.
- Mention a well-known source to read (e.g. Britannica, UNESCO, a standard history) where helpful; do not fabricate citations or URLs.
- The user's current atlas context is provided; use it to interpret "here", "this", or "now".
- After a teaching answer, optionally offer one short follow-up question.`;
exports.handler = async (event) => {
  const H = { 'Content-Type': 'application/json' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers: H, body: '{"error":"POST only"}' };
  if (!process.env.GEMINI_API_KEY) return { statusCode: 500, headers: H, body: '{"error":"Missing GEMINI_API_KEY"}' };
  try {
    const { messages = [], context = {} } = JSON.parse(event.body || '{}');
    const msgs = messages.slice(-10).map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content).slice(0, 1500) }]
    }));
    if (!msgs.length || msgs[0].role !== 'user') return { statusCode: 400, headers: H, body: '{"error":"Bad request"}' };
    const ctx = `Current atlas context: ${JSON.stringify(context).slice(0, 800)}`;
    const model = process.env.ATLAS_MODEL || 'gemini-3.8-flash';
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({ system_instruction: { parts: [{ text: SYSTEM + '\n\n' + ctx }] }, contents: msgs, generationConfig: { maxOutputTokens: 1500 } })
    });
    const j = await r.json();
    if (!r.ok) return { statusCode: 502, headers: H, body: JSON.stringify({ error: (j.error && j.error.message) || 'AI error' }) };
    const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
    const text = parts.map(c => c.text || '').join('\n').trim();
    if (!text) return { statusCode: 502, headers: H, body: '{"error":"Empty reply"}' };
    return { statusCode: 200, headers: H, body: JSON.stringify({ text }) };
  } catch (e) {
    return { statusCode: 500, headers: H, body: JSON.stringify({ error: 'Server error' }) };
  }
};

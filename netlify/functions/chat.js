// ATLAS chat proxy. Keeps your API key secret on Netlify's server.
// Uses Groq (free tier) if GROQ_API_KEY is set, otherwise Gemini if GEMINI_API_KEY is set.
// Optional: ATLAS_MODEL to change the model.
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
  const out = (code, obj) => ({ statusCode: code, headers: H, body: JSON.stringify(obj) });
  if (event.httpMethod !== 'POST') return out(405, { error: 'POST only' });
  const groq = process.env.GROQ_API_KEY, gem = process.env.GEMINI_API_KEY;
  if (!groq && !gem) return out(500, { error: 'No API key set (add GROQ_API_KEY in Netlify)' });
  try {
    const { messages = [], context = {} } = JSON.parse(event.body || '{}');
    const clean = messages.slice(-10).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content).slice(0, 1500) }));
    if (!clean.length || clean[0].role !== 'user') return out(400, { error: 'Bad request' });
    const sys = SYSTEM + '\n\nCurrent atlas context: ' + JSON.stringify(context).slice(0, 800);
    let text = '';
    if (groq) {
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + groq },
        body: JSON.stringify({ model: process.env.ATLAS_MODEL || 'llama-3.3-70b-versatile', max_tokens: 900, messages: [{ role: 'system', content: sys }, ...clean] })
      });
      const j = await r.json();
      if (!r.ok) return out(502, { error: (j.error && j.error.message) || 'Groq error ' + r.status });
      text = (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content || '').trim();
    } else {
      const model = process.env.ATLAS_MODEL || 'gemini-3.8-flash';
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': gem },
        body: JSON.stringify({ system_instruction: { parts: [{ text: sys }] }, contents: clean.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })), generationConfig: { maxOutputTokens: 1500 } })
      });
      const j = await r.json();
      if (!r.ok) return out(502, { error: (j.error && j.error.message) || 'Gemini error ' + r.status });
      const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
      text = parts.map(c => c.text || '').join('\n').trim();
    }
    if (!text) return out(502, { error: 'Empty reply' });
    return out(200, { text });
  } catch (e) {
    return out(500, { error: 'Server error' });
  }
};

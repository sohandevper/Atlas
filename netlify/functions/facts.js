// Fetches country facts on the server (avoids phone/browser blocking). No key needed.
exports.handler = async (event) => {
  const q = event.queryStringParameters || {};
  const H = { 'Content-Type': 'application/json' };
  const get = async (u) => {
    try {
      const r = await fetch(u);
      if (r.ok) { const j = await r.json(); return Array.isArray(j) ? j[0] : j; }
    } catch (e) {}
    return null;
  };
  const F = 'fields=name,cca3,capital,population,area,region,subregion,currencies,languages,borders,flag';
  const code = String(q.code || '').replace(/[^A-Za-z]/g, '').slice(0, 3);
  const name = encodeURIComponent(String(q.name || '').slice(0, 80));
  const B = 'https://restcountries.com/v3.1/';
  let d = null;
  if (code.length === 3) d = (await get(B + 'alpha/' + code + '?' + F)) || (await get(B + 'alpha/' + code));
  if (!d && name) d = (await get(B + 'name/' + name + '?fullText=true')) || (await get(B + 'name/' + name));
  if (!d) return { statusCode: 404, headers: H, body: '{"error":"not found"}' };
  return { statusCode: 200, headers: H, body: JSON.stringify(d) };
};

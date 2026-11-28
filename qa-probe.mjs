const get = async (u) => {
  try {
    const r = await fetch(u);
    const t = await r.text();
    return { u, status: r.status, len: t.length, snippet: t.slice(0, 300) };
  } catch (e) { return { u, err: String(e) }; }
};
const res = await Promise.all([
  get("http://localhost:3000/t/eclipse"),
  get("http://localhost:3000/"),
  get("http://localhost:4001/"),
]);
console.log(JSON.stringify(res, null, 2));

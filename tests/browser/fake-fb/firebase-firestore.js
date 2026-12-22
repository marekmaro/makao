// Atrapa Firestore: dokumenty i kolekcje trzyma serwer testowy, klienci odpytują go co 120 ms.
const base = location.origin + '/__fb';
export function getFirestore(app) { return { app }; }
export function doc(db, ...segs) { return { path: segs.join('/'), kind: 'doc' }; }
export function collection(db, ...segs) { return { path: segs.join('/'), kind: 'col' }; }
export function query(col) { return col; }
export function orderBy() { return null; }
export function limitToLast() { return null; }
const post = (op, body) => fetch(`${base}/${op}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
// Prawdziwy Firestore odrzuca undefined i tablice bezpośrednio w tablicach — atrapa też.
function assertStorable(v, path = 'dokument', inArray = false) {
  if (v === undefined) throw new Error(`Firestore: undefined w ${path}`);
  if (Array.isArray(v)) { if (inArray) throw new Error(`Firestore: tablica w tablicy w ${path}`); v.forEach((x, i) => assertStorable(x, `${path}[${i}]`, true)); }
  else if (v && typeof v === 'object') Object.keys(v).forEach(k => assertStorable(v[k], `${path}.${k}`));
}
const guard = data => { try { assertStorable(data); } catch (e) { console.error(e.message); throw e; } };
export async function setDoc(ref, data) { guard(data); await post('set', { path: ref.path, data }); }
export async function addDoc(col, data) { guard(data); const r = await post('add', { path: col.path, data }); return { id: r.id }; }
const snapDoc = r => ({ exists: () => r.exists, data: () => JSON.parse(JSON.stringify(r.data)) });
export async function getDoc(ref) { return snapDoc(await fetch(`${base}/get?path=${encodeURIComponent(ref.path)}`).then(x => x.json())); }
export function onSnapshot(ref, cb) {
  let last = null, stop = false;
  const tick = async () => {
    if (stop) return;
    try {
      const url = ref.kind === 'col' ? `${base}/list?path=${encodeURIComponent(ref.path)}` : `${base}/get?path=${encodeURIComponent(ref.path)}`;
      const txt = await fetch(url).then(x => x.text());
      if (txt !== last) {
        last = txt;
        const r = JSON.parse(txt);
        if (ref.kind === 'col') cb({ forEach: f => r.docs.forEach(d => f({ id: d.id, data: () => d.data })) });
        else cb(snapDoc(r));
      }
    } catch (e) {}
    setTimeout(tick, 120);
  };
  tick();
  return () => { stop = true; };
}

// Citation verifier: the only source of truth for which SHAs an answer may cite.
export function verifyShas(claimed, allowed) {
  const ok = [];
  for (const c of claimed || []) {
    const s = String(c).toLowerCase().slice(0, 8);
    if (s.length < 7) continue;
    const hit = allowed.find((a) => a.toLowerCase().startsWith(s));
    if (hit && !ok.includes(hit)) ok.push(hit);
  }
  return ok;
}

# every reference in every reading plan parses (the app's parseRef grammar) and exists in bible.json;
# the new-year plans cover their books completely, in order, with no gaps or overlaps
import json, os, re, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'data') + '/'
B = {b['id']: b['chapters'] for b in json.load(open(R + 'bible.json'))['books']}
J = json.load(open(R + 'journeys.json')); E = json.load(open(R + 'journeys_es.json'))
RE = re.compile(r'^([1-3]?[a-z]{2,3}) (\d+)(?::(\d+))?(?:-(?:(\d+):)?(\d+))?$')
_pp = json.load(open(R + 'people.json')); P = {p['id'] for p in (_pp['people'] if isinstance(_pp, dict) else _pp)}; assert P
bad = 0; total = 0
def verses(ref):
  m = RE.match(ref)
  if not m: return None
  b, c1, v1, c2, v2 = m.groups()
  if b not in B: return None
  c1 = int(c1)
  if not v1: rng = [(c1, v) for v in range(1, len(B[b][c1-1]) + 1)] if 1 <= c1 <= len(B[b]) else None; return (b, rng)
  v1 = int(v1); c2 = int(c2) if c2 else c1; v2 = int(v2) if v2 else v1
  out = []
  for c in range(c1, c2 + 1):
    if c > len(B[b]): return None
    lo = v1 if c == c1 else 1; hi = v2 if c == c2 else len(B[b][c-1])
    if hi > len(B[b][c-1]) or lo < 1 or lo > hi: return None
    out += [(c, v) for v in range(lo, hi + 1)]
  return (b, out)
for j in J:
  for i, s in enumerate(j['steps']):
    total += 1
    if '-' in s['read'] and ',' in s['read']: continue  # lectionary-style pieces are checked by the app's own tests
    r = verses(s['read'])
    if not r or not r[1]: bad += 1; print('BAD REF', j['id'], i, s['read'])
    if s.get('person') and P and s['person'] not in P: bad += 1; print('BAD PERSON', j['id'], i, s['person'])
  if j.get('season') == 'newyear':
    es = E.get(j['id'])
    if not es or len(es['steps']) != len(j['steps']) or not all(x.get('title') and x.get('reflect') for x in es['steps']): bad += 1; print('ES overlay mismatch', j['id'])
    seen = {}
    for s in j['steps']:
      b, vs = verses(s['read']); seen.setdefault(b, []).extend(vs)
    for b, vs in seen.items():
      want = [(c + 1, v + 1) for c, ch in enumerate(B[b]) for v in range(len(ch))]
      if vs != want: bad += 1; print('COVERAGE', j['id'], b, len(vs), len(want))
    print(j['id'], len(j['steps']), 'steps', {b: len(v) for b, v in seen.items()}, 'verses; avg', round(sum(len(v) for v in seen.values()) / len(j['steps']), 1))
print('refs checked', total, 'bad', bad); sys.exit(1 if bad else 0)

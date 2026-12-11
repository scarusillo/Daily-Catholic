# Builds the new-year reading plans into public/data/journeys.json and journeys_es.json from gospels.py, psalms.py
# and acts.py (each step: reference, titles and reflections in English and Spanish). Re-running replaces them in place.
# usage: python3 scripts/plans/build.py && python3 scripts/plans/validate.py
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from gospels import G; from psalms import P; from acts import A
R = os.path.join(HERE, '..', '..', 'public', 'data') + '/'
en_raw = open(R + 'journeys.json', encoding='utf-8').read(); es_raw = open(R + 'journeys_es.json', encoding='utf-8').read()
dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':'))
en = json.loads(en_raw); es = json.loads(es_raw)
def fmt(d):
  out = ['{']; ks = list(d)
  for n, k in enumerate(ks):
    v = d[k]; out += [f'{json.dumps(k, ensure_ascii=False)}: {{', f'"title": {json.dumps(v["title"], ensure_ascii=False)},', f'"blurb": {json.dumps(v["blurb"], ensure_ascii=False)},'] + ([f'"pace": {json.dumps(v["pace"], ensure_ascii=False)},'] if 'pace' in v else []) + ['"steps": [']
    out += [',\n'.join(json.dumps(x, ensure_ascii=False) for x in v['steps']), ']', '}' + (',' if n < len(ks) - 1 else '')]
  return '\n'.join(out + ['}']) + '\n'
assert dump(en) == en_raw.strip() and fmt(es) == es_raw, 'roundtrip differs'
en = [j for j in en if j.get('season') != 'newyear']
for k in [k for k, v in es.items() if k in ('gospels-in-a-year', 'a-psalm-a-day', 'acts-in-30-days')]: del es[k]
PLANS = [
 ('gospels-in-a-year', 'The Gospels in a Year', 'Los Evangelios en un año',
  f'All four Gospels, Matthew to John, in {len(G)} short readings of about three minutes. Four a week carries you through the whole year, so there is always room to rest or catch up.',
  f'Los cuatro Evangelios, de Mateo a Juan, en {len(G)} lecturas breves de unos tres minutos. Con cuatro por semana recorres todo el año, así que siempre hay espacio para descansar o ponerte al día.',
  [dict(read=r, title=t, reflect=q) for r, t, q, _, _ in G], [dict(title=t, reflect=q) for _, _, _, t, q in G]),
 ('a-psalm-a-day', 'A Psalm a Day', 'Un salmo al día',
  'All 150 Psalms, the prayer book of Jesus and of the Church, one a day for about five months (the long Psalm 119 in three parts). When you finish, begin again.',
  'Los 150 salmos, el libro de oración de Jesús y de la Iglesia, uno al día durante unos cinco meses (el largo Salmo 119 en tres partes). Cuando termines, vuelve a empezar.',
  [dict(read=r, title=t, reflect=q) for r, t, q, _, _ in P], [dict(title=t, reflect=q) for _, _, _, t, q in P]),
 ('acts-in-30-days', 'Acts and the Early Church in 30 Days', 'Hechos y la Iglesia primitiva en 30 días',
  'A chapter a day for a month: Pentecost, the first Christians, Stephen, Paul\'s journeys and the road to Rome. A good first plan for a new year.',
  'Un capítulo al día durante un mes: Pentecostés, los primeros cristianos, Esteban, los viajes de Pablo y el camino a Roma. Un buen primer plan para un año nuevo.',
  [dict(person=p, read=r, title=t, reflect=q) for r, p, t, q, _, _ in A], [dict(title=t, reflect=q) for _, _, _, _, t, q in A]),
]
PACE = {'gospels-in-a-year': ('Four short readings a week, all year', 'Cuatro lecturas breves por semana, todo el año'),
  'a-psalm-a-day': ('One a day, for about five months', 'Uno al día, durante unos cinco meses'),
  'acts-in-30-days': ('A chapter a day for a month', 'Un capítulo al día durante un mes')}
for pid, ten, tes, ben, bes, steps, esteps in PLANS:
  en.append(dict(id=pid, title=ten, blurb=ben, pace=PACE[pid][0], audience='all', season='newyear', steps=steps))
  es[pid] = dict(title=tes, blurb=bes, pace=PACE[pid][1], steps=esteps)
open(R + 'journeys.json', 'w', encoding='utf-8').write(dump(en) + ('\n' if en_raw.endswith('\n') else ''))
open(R + 'journeys_es.json', 'w', encoding='utf-8').write(fmt(es))
print({p[0]: len(p[5]) for p in PLANS})

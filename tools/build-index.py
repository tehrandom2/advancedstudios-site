#!/usr/bin/env python3
"""Regenerates the plain index in index.html (between the ATLAS:INDEX markers) from data/atlas.json,
so the no-JavaScript list and the explorer can never disagree. Usage: build-index.py <worktree>"""
import json, sys, html, re, pathlib
root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '.')
d = json.loads((root / 'data/atlas.json').read_text())
N = {n['id']: n for n in d['nodes']}
kids = {}
for n in d['nodes']:
    if n.get('parent'): kids.setdefault(n['parent'], []).append(n)
e = html.escape
def link(a, li_id=None):
    sub = f" <small>{e(a['sub'])}</small>" if a.get('sub') else ''
    idattr = f' id="{li_id}"' if li_id else ''
    return f'<li{idattr}><a href="{e(a["href"])}"><span class="v">{e(a["verb"])}</span><span>{e(a["label"])}{sub}</span></a></li>'
def article(nid, aid=None, skip_kids=()):
    n = N[nid]; out = [f'<article id="{aid or nid}">', f'<h4>{e(n["name"])}</h4>', f'<p class="tag">{e(n["tag"])}</p>', f'<p class="d">{e(n["blurb"])}</p>', '<ul>']
    for a in n['actions']: out.append(link(a))
    for k in kids.get(nid, []):
        if k['id'] in skip_kids: continue
        for i, a in enumerate(k['actions']):
            if k['id'] == 'fastaf': continue
            out.append(link(a, k['id'] if i == 0 else None))
    out.append('</ul>')
    if nid == 'ghostline': out.append('<p class="d" id="fastaf">Once called Fast AF: one game, two names.</p>')
    out.append(f'<a class="show" href="#explore" data-go="{nid}">Show {e(n["name"])} in the orchestra &rarr;</a>')
    out.append('</article>')
    return '\n'.join(out)
groups = [
  ('The Studio &middot; the flagship', None, [('studio', 'studio-index', ())]),
  ('<a href="/games/">Games</a>', 'games', [('ghostline', None, ('downloads',)), ('sick-drop', None, ()), ('the-drift', None, ()), ('greytide', None, ()), ('shoosting', None, ())]),
  ('Radio', 'radio', [('nobody-fm', None, ('music',))]),
  ('Music', 'music-hub', [('music', None, ())]),
  ('Story', 'story', [('neverending', None, ())]),
  ('Music videos', 'videos', [('music-videos', None, ())]),
  ('Television', 'tv', [('wet-pockets', None, ())]),
  ('Elsewhere', 'elsewhere', [('downloads', None, ())]),
]
out = ['<div class="idx">']
for title, gid, arts in groups:
    out.append(f'<section{f" id={chr(34)}{gid}{chr(34)}" if gid else ""}><h3>{title}</h3>')
    if gid == 'games':
        out.append('<article id="slinger"><h4>Slinger</h4><p class="tag">PC game · online arena</p>'
                   '<ul><li><a href="/games/slinger/"><span class="v">Play</span>'
                   '<span>Get Slinger <small>downloads &amp; live lobbies</small></span></a></li></ul></article>')
    for nid, aid, skip in arts: out.append(article(nid, aid, skip))
    out.append('</section>')
out.append('</div>')
out.append('<div class="rel"><h3 id="lines">The connections, each with its source</h3><ul>')
for ed in d['edges']:
    a, b = N[ed['from']], N[ed['to']]
    out.append(f'<li id="line-{ed["id"]}"><span class="k">{e(d["kinds"][ed["kind"]]["label"])}</span> <b>{e(a["name"])}</b> {e(ed["label"])} <b>{e(b["name"])}</b>. {e(ed["statement"])}<br>'
               f'<a href="{e(ed["source"]["url"])}">Source: {e(ed["source"]["label"])}</a> <a class="show" href="#explore" data-go="line/{ed["id"]}">Show this line &rarr;</a></li>')
out.append('</ul></div>')
p = root / 'index.html'; s = p.read_text()
s2, n = re.subn(r'(<!-- ATLAS:INDEX:START[^>]*-->\n).*?(<!-- ATLAS:INDEX:END -->)', lambda m: m.group(1) + '\n'.join(out) + '\n' + m.group(2), s, flags=re.S)
assert n == 1, 'markers not found'
p.write_text(s2); print('index regenerated:', len(d['nodes']), 'nodes,', len(d['edges']), 'edges')

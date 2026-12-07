import re, json, html
E = html.escape
import os
HERE = os.path.dirname(os.path.abspath(__file__))
os.chdir(os.path.join(HERE, 'src'))
ROOT = HERE + '/'
md = open(ROOT + 'content/master-narrative.md').read()
caps = json.load(open(ROOT + 'content/capability-catalog.json'))
play = open(ROOT + 'content/practice-playbook.md').read()

# ---------- parse the narrative: on-page copy only ----------
chapters, pages = [], {}
cur = None
for sec in re.split(r'\n(?=### |## )', md):
    head = sec.split('\n', 1)[0]
    m = re.match(r'## (\d\d) — (.+?) \((?:pages )?(.+?)\)', head)
    if m: cur = {'n': m.group(1), 'title': m.group(2), 'pages': m.group(3), 'ids': []}; chapters.append(cur); continue
    m = re.match(r'### (\d\d) / (.+)', head)
    if not m: continue
    pg = {'n': m.group(1), 'name': m.group(2), 'heads': [], 'blocks': [], 'labels': {}}
    spoken = False
    for line in sec.split('\n')[1:]:
        line = line.strip()
        if line.startswith('**Tom, spoken opening'): spoken = True; continue      # presenter note: this line and the paragraph under it are not rendered
        if spoken and line: spoken = False; continue
        if not line or line == '**On-page**' or line.startswith('**Presenter notes') or line.startswith('**Visual'): continue
        if line.startswith('# '): pg['heads'].append(line[2:]); continue
        m2 = re.match(r'\*\*Pull quote:\*\*\s*(.+)', line)
        if m2: pg['blocks'].append(('q', m2.group(1))); continue
        m2 = re.match(r'\*\*(Graphic labels|Graphic|Small future-state teaser|Step tags|Step note):\*\*\s*(.+)', line)
        if m2: pg['labels'][m2.group(1)] = m2.group(2); continue
        m2 = re.match(r'- \*\*(.+?)\*\*(?: —)?\s*(.+)', line)
        if m2: pg['blocks'].append(('li', m2.group(1), m2.group(2))); continue
        m2 = re.match(r'\*\*(.+?)\*\*(?: —)?\s+(.+)', line)
        if m2: pg['blocks'].append(('item', m2.group(1), m2.group(2))); continue
        m2 = re.match(r'\*\*(.+?)\*\*$', line)
        if m2: pg['blocks'].append(('ih', m2.group(1))); continue
        pg['blocks'].append(('p', line))
    pages[pg['n']] = pg; cur['ids'].append(pg['n'])

def paras(blocks):
    ps = [b[1] for b in blocks if b[0] == 'p']
    return '<div class="copy">' + ''.join(f'<p data-r="{i+1}">{E(t)}</p>' for i, t in enumerate(ps)) + '</div>' if ps else ''
def rows(items):
    return '<div class="rows">' + ''.join(f'<div class="rowi" data-r="{i}"><strong>{E(a)}</strong><span>{E(b)}</span></div>' for i, (a, b) in enumerate(items)) + '</div>'
def split_at(blocks, kinds):
    """paragraphs before the first block of the given kinds, the blocks of those kinds, paragraphs after"""
    idx = [i for i, b in enumerate(blocks) if b[0] in kinds]
    if not idx: return blocks, [], []
    return blocks[:idx[0]], [b for b in blocks if b[0] in kinds], blocks[idx[-1] + 1:]

cap_by_name = {c['name']: c for c in caps['capabilities']}
PRI = {'pilot-proposed': ('Proposed pilot', 'pilot'), 'next-priority': ('Next priority', 'next'), 'future-opportunity': ('Future opportunity', '')}

# ---------- figures ----------
def fig03(pg):
    lead = [('p', 'We have all experienced strategy having considerable runway while design gets compressed at the end.')]   # his line, lifted from this page's presenter notes
    # Before / Now as two timelines of the same length, drawn with frames: an "option" is one small frame, the intro's option card seen from further back.
    # Times are seconds after the figure comes into view. Sibling step 70ms (Before frames), 40ms for the pour.
    fr = lambda cls, d, extra='': f'<i class="fr{cls}" style="--d:{d:.2f}s"{extra}></i>'
    before = ('<i class="bar strat" style="grid-column:1;--d:0s;--t:1.6s"></i><em style="grid-column:1;--d:.2s">Strategy</em>'
              + '<div class="frs c3" style="grid-column:2">' + fr('', 1.6) + fr('', 1.67) + fr(' ship', 1.74) + '</div><em class="mid" style="grid-column:2;--d:1.7s">Design, squeezed</em>'
              + '<i class="bar build fade" style="grid-column:3;--d:2.2s"></i><em style="grid-column:3;--d:2.2s">Build</em>')
    field = ''.join(fr((' first' if k == 0 else '') + (' x' if k % 7 > 4 else ''), .7 + k * .04) for k in range(21))
    ground = ''.join(fr(' dim' if k in (1, 2, 5) else '', 2.0 + k * .05) for k in range(6))
    now = ('<i class="bar strat" style="grid-column:1;--d:.3s;--t:.4s"></i><em style="grid-column:1;--d:.4s">Strategy</em>'
           + f'<div class="frs c7" style="grid-column:2"><span class="fpa2" style="--d:.7s">First plausible answer</span>{field}</div><em style="grid-column:2;--d:.9s">Explore wide</em>'
           + f'<div class="frs c2" style="grid-column:3">{ground}</div><em class="mid" style="grid-column:3;--d:2.1s">Ground</em>'
           + '<i class="fr dec" style="grid-column:4;--d:3.3s"></i><em style="grid-column:4;--d:3.4s">Decide</em>'
           + '<i class="bar build fade" style="grid-column:5;--d:3.8s"></i><em style="grid-column:5;--d:3.8s">Build</em>')
    return paras(lead + pg['blocks']) + f"""<figure class="fig f03" data-r="3" role="img" aria-label="Two timelines of the same length. Before: a long strategy phase, three design options squeezed in with the last one shipped, then build. Now: a short strategy phase, many explored options with the first plausible answer passed early, a smaller grounded set, one chosen direction, then build.">
<div class="tl2">
<div class="r"><span class="lk">Before</span><div class="trk b">{before}</div></div>
<div class="r"><span class="lk">Now</span><div class="trk n">{now}</div></div>
</div>
<p class="note">Don't go fast to final. Go fast to possibilities.</p></figure>"""

def fig08(pg):
    L = [x.strip() for x in pg['labels']['Graphic labels'].split('?') if x.strip()]
    L = [tuple(t.strip() for t in x.split('—')) for x in L]
    D = ['The future vision.', 'The experience we’re shaping today.', 'The details that make it feel right.']   # his own phrases, from this page's first line
    btn = ''.join(f'<button type="button"><span class="n">{i + 1:02d}</span><strong>{E(a)}</strong><span class="q">{E(b)}?</span><span class="d">{E(D[i])}</span></button>' for i, (a, b) in enumerate(L))
    svg = '<svg viewBox="0 0 400 300" aria-hidden="true"><g class="zoom">' '<g class="lv l0"><rect x="24" y="22" width="352" height="256" rx="16"/><path class="dt" d="M44 46h60M44 58h34"/><circle class="dt" cx="352" cy="50" r="5"/></g>' '<g class="lv l1"><rect x="100" y="78" width="200" height="150" rx="10"/><path class="dt" d="M114 94h44M114 212h70M250 212h36"/><path class="dt" d="M114 110h36v80h-36zM250 110h36v80h-36z"/></g>' '<g class="lv l2"><rect x="164" y="124" width="72" height="54" rx="5"/><path class="dt" d="M172 136h28M172 144h18M172 152h23"/><circle class="dt" cx="224" cy="166" r="4"/><path class="dt" d="M172 164h30v6h-30z"/></g>' '</g></svg>'
    return paras(pg['blocks']) + f'<figure class="fig" data-r="3"><div class="alt" data-alt><div class="frames">{svg}</div><div class="alist">{btn}</div></div></figure>'

FEEDBACK = [["Make it bigger", "What needs to be understood first, and does the hierarchy support that?"],                        # from the narrative
            ["I don’t like the color", "What should this color signal, and does it support that?"],                         # drafted, awaiting Tom
            ["Can we make it pop?", "Where should attention go first, and what’s competing with it?"],                     # drafted, awaiting Tom
            ["Add more detail", "What decision does someone need to make here, and what’s missing for them to make it?"]]  # drafted, awaiting Tom
def fig10(pg):
    arrow = lambda d: f'<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="{d}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    return paras(pg['blocks']) + f'<figure class="fig f10" data-r="3" data-fb="{E(json.dumps(FEEDBACK))}"><div class="fbhead"><span class="tag">Illustrative</span><div class="pg"><button type="button" aria-label="Previous example">{arrow("M10 3L5 8l5 5")}</button><span class="ix" aria-live="polite"></span><button type="button" aria-label="Next example">{arrow("M6 3l5 5-5 5")}</button></div></div><div class="fb2"><div class="a"><span class="lk">Instead of</span><q></q></div><div class="b"><span class="lk">Ask</span><q></q></div></div></figure>'

def fig12(pg):
    import math
    def pod(cx, n, name, rot):
        out, pts = '', []
        for k in range(n):
            a = rot + k * 2 * math.pi / n; pts.append((cx + 96 * math.cos(a), 112 + 76 * math.sin(a)))
        for k, (x, y) in enumerate(pts):
            out += f'<line pathLength="1" x1="{cx}" y1="112" x2="{x:.1f}" y2="{y:.1f}" style="transition-delay:{.3 + k * .12:.2f}s"/>'
        out += f'<circle class="p halo" cx="{cx}" cy="112" r="26"/><rect class="p work" x="{cx - 9}" y="103" width="18" height="18" rx="4"/>'
        for k, (x, y) in enumerate(pts):
            out += f'<circle class="pulse" cx="{x:.1f}" cy="{y:.1f}" r="3.5" style="--dx:{cx - x:.1f}px;--dy:{112 - y:.1f}px;animation-delay:{k * .55:.2f}s"/><circle class="p {"lead" if k == 0 else "ring"}" cx="{x:.1f}" cy="{y:.1f}" r="11" style="transition-delay:{.1 + k * .12:.2f}s"/>'
        return out + f'<text x="{cx}" y="236" text-anchor="middle">{name}</text>'
    svg = f'<svg class="podsvg" viewBox="0 0 640 250" role="img" aria-label="Two illustrative mixed pods, sizes 4 and 3, each around one piece of work">{pod(170, 4, "Pod of 4", -2.2)}{pod(470, 3, "Pod of 3", -1.2)}</svg>'
    return paras(pg['blocks']) + f"""<figure class="fig f12" data-r="3"><div class="podcol">{svg}
<div class="plegend"><span><i></i>Design lead</span><span><i class="r"></i>Designer</span><span><i class="w"></i>The work in progress</span></div></div>
<p class="note">Two illustrative mixed pods, sizes 4 and 3. No named assignments yet.</p></figure>"""

def fig05(pg):
    links = {'Design Infrastructure': ('c05', 'Enable', '05'), 'A Culture of Critique': ('c04', 'Develop', '04'), 'Intentional Excellence': ('c07', 'Elevate', '07')}
    before, items, after = split_at(pg['blocks'], ('item',))
    cards = ''.join(f'<a class="pcard" href="#{links[a][0]}" data-r="{i}"><span class="tag">{links[a][1]}</span><h4>{E(a)}</h4><p>{E(b)}</p><span class="go">Chapter {links[a][2]} &rarr;</span></a>' for i, (_, a, b) in enumerate(items))
    return paras(before) + f'<div class="cards3">{cards}</div>' + paras(after)

def fig09(pg):
    return paras(pg['blocks']) + '''<figure class="fig" data-r="3"><div class="org">
<div class="lead"><strong>Growth AI / Creative Lead</strong><span>Vision, direction, talent, creative excellence.</span></div><i class="stem"></i>
<div class="pfs"><div class="pf"><strong>Design Lead</strong><span>Vibe</span></div><div class="pf"><strong>Design Lead</strong><span>AI Pulse</span></div><div class="pf"><strong>Design Lead</strong><span>Conversational Intelligence (Zenith)</span></div></div>
<i class="stem"></i><div class="pf"><strong>Design talent</strong><span>Individual assignments not confirmed.</span></div></div></figure>'''

def fig11(pg):
    before, items, after = split_at(pg['blocks'], ('li',))
    rws = {r[0]: r for r in ([c.strip() for c in x.strip('|').split('|')] for x in play.split('\n') if x.startswith('| ')) if len(r) == 4}
    data = [[a, b, rws[a.split()[0]][2], rws[a.split()[0]][3]] for _, a, b in items]
    btns = ''.join(f'<button type="button">{E(d[0])}</button>' for d in data)
    return paras(before) + f'<figure class="fig" data-r="2" data-levels="{E(json.dumps(data))}"><div class="seg" role="group" aria-label="Critique levels">{btns}</div><div class="panel" aria-live="polite"></div></figure>' + paras(after)

def fig13(pg):
    names = ['Intent', 'Exploration', 'Experience', 'Craft', 'Release']
    rws = [[c.strip() for c in r.strip('|').split('|')] for r in play.split('\n') if r.startswith('| ')]
    data = [r for r in rws if len(r) == 4 and r[0] in names]
    assert [d[0] for d in data] == ['Intent', 'Exploration', 'Experience', 'Craft', 'Release'], data
    btns = ''.join(f'<button type="button">{E(d[0])}</button>' for d in data)
    return paras(pg['blocks']) + f'<figure class="fig" data-r="3" data-stages="{E(json.dumps(data))}"><div class="seg rail" role="group" aria-label="Stage of the work">{btns}</div><div class="panel" aria-live="polite"></div></figure>'

def fig14(pg):
    import math
    ticks = ''.join(f'<line x1="{200 + 88 * math.sin(k * math.pi / 6):.1f}" y1="{200 - 88 * math.cos(k * math.pi / 6):.1f}" x2="{200 + 97 * math.sin(k * math.pi / 6):.1f}" y2="{200 - 97 * math.cos(k * math.pi / 6):.1f}"/>' for k in range(12))
    return paras(pg['blocks']) + f'''<figure class="fig" data-r="3"><div class="loop" data-loop><svg viewBox="0 0 400 400" aria-hidden="true"><circle class="trk" cx="200" cy="200" r="150" pathLength="1"/><g class="nt">{ticks}</g><circle class="orb" cx="200" cy="50" r="6"/></svg>
<b style="left:50%;top:12.5%">Build</b><b style="left:87.5%;top:50%">Critique</b><b style="left:50%;top:87.5%">Codify</b><b style="left:12.5%;top:50%">Enable</b><em>Collective design intelligence</em></div></figure>'''

def fig15(pg):
    fams = ''
    for f in caps['families']:
        cs = [c for c in caps['capabilities'] if c['family'] == f]
        lis = ''.join(f'<li><button type="button" class="capb" data-id="{c["id"]}" data-p="{c["priority"]}" aria-pressed="false"><i class="dot {PRI[c["priority"]][1]}"></i>{E(c["name"])}</button></li>' for c in cs)
        fams += f'<div class="fam"><h5>{E(f)}<small>{len(cs):02d}</small></h5><ul>{lis}</ul></div>'
    n = lambda k: sum(1 for c in caps['capabilities'] if c['priority'] == k)
    dot = lambda c: f'<i class="dot {c}" style="display:inline-block;margin-right:7px"></i>'
    legend = f'<div class="libcount"><span>{dot("pilot")}{n("pilot-proposed")} proposed pilots</span><span>{dot("next")}{n("next-priority")} next priorities</span><span>{dot("")}{n("future-opportunity")} future opportunities</span><span class="tag">Subject to change</span></div>'
    filt = '<div class="seg" role="group" aria-label="Filter by priority"><button type="button" data-f="all" aria-pressed="true">All 30</button><button type="button" data-f="pilot-proposed" aria-pressed="false">Pilots</button><button type="button" data-f="next-priority" aria-pressed="false">Next</button><button type="button" data-f="future-opportunity" aria-pressed="false">Future</button></div>'
    return paras(pg['blocks']) + f'<figure class="fig" data-r="3" data-library><div class="libbar">{filt}{legend}</div><div class="lib"><div class="fams">{fams}</div><div class="capd" aria-live="polite"></div></div><p class="note">{E(caps["status"])}</p></figure>'

def fig16(pg):
    return paras(pg['blocks']) + '''<figure class="fig" data-r="3" data-model="abc"><div class="seg" role="group" aria-label="Three ways to make capabilities accessible"><button type="button" data-m="A">A / Fragmented</button><button type="button" data-m="B">B / Monolithic</button><button type="button" data-m="C">C / Composable</button></div>
<div class="model" data-mode="A" role="img" aria-label="The same thirty capabilities arranged three ways"><svg aria-hidden="true"></svg><i class="mono-box"></i></div><p class="mcap" aria-live="polite"></p><p class="note">Three alternatives, shown with the same thirty capabilities. Model C is a direction we want to test, not something deployed.</p></figure>'''

def fig17(pg):
    teaser = pg['labels']['Small future-state teaser']
    return paras(pg['blocks']) + f'''<figure class="fig" data-r="3" data-model="scn"><div class="seg" role="group" aria-label="Example requests"><button type="button">Explore an idea</button><button type="button">Refine an experience</button><button type="button">Prepare for release</button></div>
<div class="model" data-mode="C" role="img" aria-label="Only the relevant capabilities activate for a request"><svg aria-hidden="true"></svg><i class="mono-box"></i></div><div class="scn" style="margin-top:20px" aria-live="polite"></div><p class="note">Concept illustration. These scenarios are fixtures, not live AI or actual evaluations.</p></figure>
<div class="copy"><p data-r="1">{E(teaser)}</p></div>'''

def fig18(pg):
    ring = lambda r: f'<circle cx="150" cy="150" r="{r}" fill="none" stroke="rgba(255,255,255,.25)"/>'
    me = '<circle cx="150" cy="150" r="16" fill="#f2f2f2"/><text x="150" y="196" text-anchor="middle" font-size="13" fill="rgba(242,242,242,.7)">Designer</text>'
    words = ['Research', 'Explore', 'Prototype', 'Communicate', 'Evaluate']
    import math
    orb = ''
    for i, w in enumerate(words):
        r = 95 if i % 2 == 0 else 135; a = i * 2 * math.pi / 5 - 1.2; x, y = 150 + r * math.cos(a), 150 + r * math.sin(a)
        orb += f'<line class="spoke" pathLength="1" x1="150" y1="150" x2="{x:.1f}" y2="{y:.1f}" style="transition-delay:{.3 + i * .07:.2f}s"/><circle class="ag" cx="{x:.1f}" cy="{y:.1f}" r="6" style="transition-delay:{.5 + i * .07:.2f}s"/><circle class="go" cx="150" cy="150" r="3" style="--dx:{x - 150:.1f}px;--dy:{y - 150:.1f}px;animation-delay:{i * .9:.1f}s"/>'
    steps = [(b[1], b[2]) for b in pg['blocks'] if b[0] == 'item']; tags = [t.strip() for t in pg['labels']['Step tags'].split('/')]; assert len(steps) == len(tags) == 3
    cards = ''.join(f'<div class="pcard" data-r="{i}" style="min-height:0"><span class="tag">{E(tags[i])}</span><h4>{E(a)}</h4><p>{E(t)}</p></div>' for i, (a, t) in enumerate(steps))
    # the aria sentence on the second diagram is drafted (not narrative copy), approved by Tom as written, 6 Dec: it says the five points are jobs for one assistant, not five agents
    return paras(pg['blocks']) + f'''<figure class="fig" data-r="3"><div class="cap2"><figure><svg viewBox="0 0 300 300" aria-hidden="true">{ring(95)}{me}</svg><figcaption>Traditional resourcing</figcaption></figure>
<figure role="group" aria-label="Designer + one assistant. The five points around the designer are jobs the one assistant takes on, not five agents: {", ".join(words)}."><svg viewBox="0 0 300 300" aria-hidden="true">{ring(95)}{ring(135)}{orb}{me}</svg><figcaption>Designer + one assistant</figcaption><div class="chipsline">{"".join(f"<span class=tag>{w}</span>" for w in words)}</div></figure></div><p class="note" style="text-align:center;margin-inline:auto">Extend capacity. Preserve human accountability.</p></figure>
<div class="cards3">{cards}</div><p class="note">{E(pg["labels"]["Step note"])}</p>'''

def fig19(pg):
    b = pg['blocks']; cards = ''; tail = []
    i = 0
    while i < len(b):
        if b[i][0] == 'ih':
            name, txt = b[i][1], b[i + 1][1]; c = cap_by_name[name]
            cards += f'<div class="pcard" data-r="{len(cards) and 1}"><div class="chipsline" style="margin:0"><span class="tag hot"><i class="dot pilot"></i>Proposed pilot</span><span class="tag">Subject to change</span></div><h4>{E(name)}</h4><p>{E(txt)}</p><details class="more"><summary>Details</summary><dl class="kv"><dt>Solves</dt><dd>{E(c["solves"])}</dd><dt>When</dt><dd>{E(c["when"])}</dd><dt>Audience</dt><dd>{E(c["audience"])}</dd></dl></details></div>'
            i += 2
        else: tail.append(b[i]); i += 1
    return f'<div class="cards2">{cards}</div>' + paras(tail)

def fig22(pg):
    before, items, after = split_at(pg['blocks'], ('item',))
    extra = {'Conversational Intelligence': '<button type="button" class="btn" data-live="work/zenith.html" data-title="Zenith, live prototype">Open the live prototype</button>',
             'Vibe': '<button type="button" class="btn" data-live="work/mars/index.html" data-title="Vibe Mars colony, proof of concept">Open the Mars colony prototype</button>', 'Vibe OS': '<button type="button" class="btn" data-live="work/vibeos-insights/index.html" data-title="Vibe OS Insights, demo feed">Open Vibe OS Insights</button>', 'Golden Ticket': '<button type="button" class="btn" data-live="work/golden-ticket.html" data-title="Golden Ticket, prototype">Open the Golden Ticket</button>'}
    # A deck you move through (the technique is Google Flow's "Flow Sessions": a list of names, and cards offset in depth by their distance
    # from the chosen one). Names and descriptions are his, verbatim. The pictures are frames captured from the prototypes themselves.
    # The kind labels reuse the wording already on the buttons' titles.
    # Golden Ticket (7 Dec) replaces the Do-Go Mapping placeholder. Its name is shortened with Tom's say-so; its description line, kind label and
    # button text are DRAFTED, not Tom's words: needs Tom before publishing.
    IMG = {'Vibe': 'media/work-vibe.jpg', 'Conversational Intelligence': 'media/work-ci.jpg', 'Vibe OS': 'media/work-vibeos.jpg', 'Golden Ticket': 'media/work-ticket.jpg'}
    KIND = {'Vibe': 'Proof of concept', 'Conversational Intelligence': 'Live prototype', 'Vibe OS': 'Demo feed', 'Golden Ticket': 'Prototype'}
    PLAY = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M6 3.5v11l9-5.5z" fill="currentColor"/></svg>'
    ARW = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    import re as _re
    def cta(a):
        m = _re.search(r'data-live="([^"]+)" data-title="([^"]+)">([^<]+)<', extra[a]); return m.groups() if m else None
    names = ''.join(f'<button type="button" aria-pressed="{str(i == 0).lower()}"{" class=on" if i == 0 else ""}>{E(a)}</button>' for i, (_, a, t) in enumerate(items))
    cards = ''
    for i, (_, a, t) in enumerate(items):
        c = cta(a)
        inner = (f'<img src="{IMG[a]}" alt="" loading="lazy" decoding="async"><button type="button" class="rl-play" data-live="{c[0]}" data-title="{c[1]}" aria-label="{E(c[2])}"><i>{PLAY}</i></button>'
                 if c else '<div class="rl-ph"><span class="tag">Example needed</span></div>')
        cards += f'<div class="rl-card{" on" if i == 0 else ""}" style="--o:{i};--a:{i}">{inner}</div>'
    panes = ''.join(f'<div class="rl-pane{" on" if i == 0 else ""}"><span class="tag">{KIND[a]}</span><p>{E(t)}</p>{extra[a] if cta(a) else ""}</div>' for i, (_, a, t) in enumerate(items))
    nav = f'<div class="rl-nav"><button type="button" aria-label="Previous">{ARW}</button><button type="button" aria-label="Next" class="dn">{ARW}</button><span class="rl-ix">01 / {len(items):02d}</span></div>'
    sub = ''.join(f'<p class="rl-sub">{E(b[1])}</p>' for b in after if b[0] == 'p')  # the narrative's closing line, moved up under the headline
    head = f'<div class="rl-head"><div class="rl-kick"><b>{pg["n"]}</b>{E(pg["name"])}</div><h3 class="hl">{"".join(f"<span>{E(h)}</span>" for h in pg["heads"])}</h3>{sub}</div>'
    back = '<canvas class="rl-gl" aria-hidden="true"></canvas><i class="rl-glass" aria-hidden="true"></i>'
    desk = f'{back}{head}<div class="reel-d"><div class="rl-names"><div class="rl-list">{names}</div></div><div class="rl-deck">{cards}</div><div class="rl-info"><div class="rl-panes">{panes}</div>{nav}</div></div>'
    mob = ''.join(f'<div class="rm">{(f"""<img src="{IMG[a]}" alt="" loading="lazy" decoding="async">""" if a in IMG else """<div class="rl-ph"><span class="tag">Example needed</span></div>""")}{(f"""<span class="tag">{KIND[a]}</span>""" if a in IMG else "")}<strong>{E(a)}</strong><p>{E(t)}</p>{extra[a] if cta(a) else ""}</div>' for (_, a, t) in items)
    return paras(before) + f'<figure class="fig reel" data-r="3" data-reel>{desk}<div class="reel-m">{mob}</div></figure>'

def fig23(pg):
    before, items, after = split_at(pg['blocks'], ('item',))
    weeks = ['01', '02', '03']      # sequence only; the durations live in practice-playbook.md, 'Timing (proposed, not on the site)'
    cards = ''.join(f'<div class="pcard" data-r="{i}" style="min-height:0"><span class="tag">{weeks[i]}</span><h4>{E(a)}</h4><p>{E(t)}</p></div>' for i, (_, a, t) in enumerate(items))
    return paras(before) + f'<div class="cards3">{cards}</div>' + paras(after)

def fig24(pg):
    cad = ['Continuous feedback and event-triggered validation']      # the review intervals live in practice-playbook.md, 'Timing (proposed, not on the site)'
    out = ['Quality of decisions', 'Independent building', 'Reduced avoidable rework', 'Creative capacity']
    return paras(pg['blocks']) + f'<figure class="fig" data-r="3"><div class="chipsline" style="margin-top:0">{"".join(f"<span class=tag>{E(c)}</span>" for c in cad)}</div><p class="cap" style="margin:26px 0 0">Outcomes</p><div class="chipsline">{"".join(f"<span class=\'tag hot\'>{E(c)}</span>" for c in out)}</div></figure>'

FIG = {'03': fig03, '05': fig05, '08': fig08, '09': fig09, '10': fig10, '11': fig11, '12': fig12, '13': fig13, '14': fig14, '15': fig15, '16': fig16, '17': fig17, '18': fig18, '19': fig19, '22': fig22, '23': fig23, '24': fig24}

def generic(pg):
    out, run_p, run_i = '', [], []
    def flush():
        nonlocal out, run_p, run_i
        if run_p: out += paras(run_p); run_p = []
        if run_i: out += rows(run_i); run_i = []
    for b in pg['blocks']:
        if b[0] == 'p':
            if run_i: flush()
            run_p.append(b)
        else:
            if run_p: flush()
            run_i.append((b[1], b[2]))
    flush(); return out

def unit(pg):
    heads = ''.join(f'<span>{E(h)}</span>' for h in pg['heads'])
    quotes = [b[1] for b in pg['blocks'] if b[0] == 'q']; pg['blocks'] = [b for b in pg['blocks'] if b[0] != 'q']
    body = FIG[pg['n']](pg) if pg['n'] in FIG else generic(pg)
    if quotes:
        qh = '<div class="pqs">' + ''.join(f'<blockquote class="pq" data-r="{i + 1}"><p>{E(q)}</p></blockquote>' for i, q in enumerate(quotes)) + '</div>'
        k = body.find('<figure class="fig'); body = body[:k] + qh + body[k:] if k >= 0 else body + qh
    if pg['n'] == '22': return f'<article class="unit cine" id="p22"><div>{body}</div></article>'
    wide = ' wide' if pg['n'] in ('15', '16', '17') else ''
    return f'<article class="unit{wide}" id="p{pg["n"]}"><div class="kick" data-r><b>{pg["n"]}</b>{E(pg["name"])}</div><div><h3 class="hl" data-r>{heads}</h3>{body}</div></article>'

_pov = [l.strip() for l in re.search(r'### Point of view.*?\*\*On-page\*\*\n(.*?)\n### ', md, re.S).group(1).split('\n') if l.strip()]
POV_LEAD, POV_REST = _pov[0][2:], _pov[1:]; assert _pov[0].startswith('# ') and len(POV_REST) == 3, _pov
hub = '<section class="pov" id="pov" data-ch="01"><div class="wrap"><p class="cap" data-r>Our point of view</p><p class="pov1" data-r="1">' + E(POV_LEAD) + '</p><div class="povrest">' + ''.join(f'<p data-r="{i + 2}">{E(t)}</p>' for i, t in enumerate(POV_REST)) + '</div></div></section>'
for ch in chapters:
    ids = [i for i in ch['ids'] if i not in ('01', '02', '25')]       # 01 and 02 are the intro; 25 is the closing
    if ch['n'] != '01':
        film = '<video class="bgv" muted loop playsinline preload="none" poster="media/chair-poster.jpg" aria-hidden="true" tabindex="-1"></video>' if ch['n'] == '07' else ''
        hub += f'<section class="opener{" vid" if film else ""}" id="c{ch["n"]}" data-ch="{ch["n"]}">{film}<div class="wrap"><div class="rule"><span class="mark" data-r>{ch["n"]}</span><span class="line" data-r></span><span class="pages" data-r="2">Pages {E(ch["pages"])}</span></div><h2 class="ct" data-r="1">{E(ch["title"])}</h2></div></section>'
    hub += f'<div class="read" data-ch="{ch["n"]}"><div class="wrap">' + ''.join(unit(pages[i]) for i in ids) + '</div></div>'
c = pages['25']
hub += '<section class="closing" id="p25" data-ch="08"><div class="wrap"><div class="closehead"><p class="cap" data-r>Our point of view</p><h2>' + ''.join(f'<span data-r="{i * 3}">{E(h)}</span>' for i, h in enumerate(c['heads'])) + '</h2></div>' + ''.join(f'<p class="closeline" data-r="8">{E(b[1])}</p>' for b in c['blocks'] if b[0] == 'p' and b[1] != 'Growth AI / Creative') + '<p class="brand" data-r="9">Growth AI / Creative</p></div></section>'

# ---------- assemble ----------
js0 = open('engine.js').read()
nav = ''.join(f'<a href="#{"stage" if ch["n"] == "01" else "c" + ch["n"]}" data-ch="{ch["n"]}" aria-label="Chapter {ch["n"]}, {E(ch["title"])}"><span class="lb">{E(ch["title"])}</span><b>{ch["n"]}</b></a>' for ch in chapters)
base = '''<!DOCTYPE html>
<html lang="en" class="locked">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Designing for Tomorrow</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600&family=Outfit:wght@500;600&display=swap" rel="stylesheet">
<style>
/* Designing for Tomorrow. One played moment up front (page 02), then the philosophy as a scroll: full-bleed chapter openers that are windows
   onto the living ground, reading on a calm dark ground, and a few sections that open up for depth. Dark by choice. Nothing here calls a model. */
:root{color-scheme:dark;--asset:#0b0503;--ink:#f2f2f2;--dim:rgba(242,242,242,.5);--hair:rgba(255,255,255,.28);--film:rgba(255,255,255,.1);--filmedge:rgba(255,255,255,.12);
  --accent:#f24d12;--font:"Onest",system-ui,sans-serif;--mono:ui-monospace,"SF Mono","Cascadia Mono",Menlo,Consolas,monospace;
  --pad:30px;--nav-fs:18px;--mark-fs:112px;--foot-fs:15px}
@media (max-width:1366px){:root{--pad:22px;--nav-fs:16px;--mark-fs:88px;--foot-fs:14px}}
@media (max-width:1100px){:root{--pad:20px;--nav-fs:15px;--mark-fs:72px}}
@media (max-width:760px){:root{--pad:18px;--nav-fs:14px;--mark-fs:56px;--foot-fs:12px}}
@media (max-height:640px){:root{--mark-fs:48px}}
*,*::before,*::after{box-sizing:border-box}
body{margin:0;background:var(--asset);color:var(--ink);font-family:var(--font);-webkit-font-smoothing:antialiased;overflow-x:hidden}
h1,h2,h3,p{margin:0;font-weight:inherit}
button,input{font:inherit;color:inherit;margin:0}
button{background:none;border:0;padding:0;cursor:pointer}
a{color:inherit}
:focus-visible{outline:2px solid #fff;outline-offset:3px;border-radius:12px}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
#ground{position:fixed;inset:0;z-index:0;background:radial-gradient(80% 70% at 60% 30%,#2a0f06 0%,var(--asset) 70%)}
#gl{display:block;width:100%;height:100%}
header{position:fixed;z-index:10;left:var(--pad);right:var(--pad);top:calc(var(--pad) * .6);display:flex;align-items:center;justify-content:space-between;gap:20px;font-size:var(--nav-fs);font-weight:500;line-height:1}
.brand{display:inline-flex;align-items:center;gap:8px;white-space:nowrap}
.brand i{width:.78em;height:.78em;border:2px solid #fff;border-radius:50%;flex:none}
.ttl{font-weight:400;color:rgba(242,242,242,.72);margin-left:6px;padding-left:14px;border-left:1px solid var(--hair)}
#prompt{color:var(--dim);font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
@media (max-width:760px){#prompt{display:none}}
@media (max-width:420px){.ttl{display:none}}
''' + open('intro.css').read() + open('glass.css').read() + open('hub.css').read() + open('type.css').read() + open('sys.css').read() + open('lift.css').read() + '''</style>
</head>
<body>
<div id="ground" aria-hidden="true"><canvas id="gl"></canvas></div>
<header><span class="brand">Growth AI / Creative<span class="ttl">Designing for Tomorrow</span></span><span id="prompt"></span><nav id="chap" aria-label="Chapters">''' + nav + '''</nav></header>

<section id="stage" data-ch="01">
  <div id="mid"><p id="narr" aria-live="polite"></p><div id="open"></div><div id="work" hidden><div id="grid"></div><div id="tray" role="group" aria-label="Choose one"></div></div></div>
  <div id="veil"></div>
  <div id="story"><h1 id="big" aria-live="polite"></h1><div id="under" class="off"></div></div>
  <div id="row" aria-hidden="true"><span id="count">00</span><span id="track"><span id="fill"></span></span><span id="rowlabel">Options</span></div>
  <div id="mine" aria-hidden="true"></div>
  <p id="fine"></p>
  <button type="button" id="skip">Skip intro</button>
</section>

<main id="hub">''' + hub + '''</main>
<div id="live" role="dialog" aria-modal="true" aria-label="Live prototype"><div class="bar"><span class="t"></span><button type="button" class="pill">Close</button></div><iframe title="Live prototype"></iframe></div>
<script>window.CAPS = ''' + json.dumps(caps['capabilities']) + ''';</script>
<script>
(() => {
"use strict";
''' + js0 + open('cards.js').read() + open('intro.js').read() + '''})();
</script>
<script>
''' + open('hub.js').read() + open('hub2.js').read() + '''</script>
</body>
</html>
'''
open(os.path.join(HERE, 'dist', 'index.html'), 'w').write(base)
print(len(base), len(pages), [c['n'] + ':' + ','.join(c['ids']) for c in chapters])

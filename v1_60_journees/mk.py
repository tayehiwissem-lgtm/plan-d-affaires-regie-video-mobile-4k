import subprocess,re
from docx import Document
from docx.shared import Pt,RGBColor,Cm
from docx.enum.section import WD_ORIENT,WD_SECTION
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
subprocess.run(['pandoc','raw.md','-f','markdown','-o','t.docx'],check=True)
d=Document('t.docx')
NAVY=RGBColor(0x1B,0x36,0x5D)
for st in d.styles:
    if st.type==1 or st.type==2:
        rp=st.element.get_or_add_rPr(); f=rp.find(qn('w:rFonts'))
        if f is not None: rp.remove(f)
        f=OxmlElement('w:rFonts')
        for a in('ascii','hAnsi','cs'): f.set(qn('w:'+a),'Calibri')
        rp.insert(0,f)
for nme,sz in(('Heading 1',17),('Heading 2',13),('Title',26),('Subtitle',14)):
    st=[x for x in d.styles if x.name==nme and x.type==1][0]; st.font.size=Pt(sz); st.font.color.rgb=NAVY; st.font.bold=True
[x for x in d.styles if x.name=='Heading 1' and x.type==1][0].paragraph_format.space_before=Pt(20)
[x for x in d.styles if x.name=='Heading 2' and x.type==1][0].paragraph_format.space_before=Pt(12)
for p in d.paragraphs:
    if p.style.name in('Body Text','First Paragraph','Compact'):
        for r in p.runs: r.font.size=Pt(10.5)
def shade(c,h):
    e=OxmlElement('w:shd'); e.set(qn('w:val'),'clear'); e.set(qn('w:fill'),h); c._tc.get_or_add_tcPr().append(e)
def fix(t,W,wide):
    nc=len(t.columns)
    L=[[c.text for c in r.cells] for r in t.rows]
    tp=t._tbl.tblPr
    for tag in('w:tblW','w:tblLayout','w:tblBorders'):
        e=tp.find(qn(tag))
        if e is not None: tp.remove(e)
    e=OxmlElement('w:tblW');e.set(qn('w:w'),str(int(W*567)));e.set(qn('w:type'),'dxa');tp.append(e)
    bd=OxmlElement('w:tblBorders')
    for s in('top','bottom','insideH'):
        x=OxmlElement('w:'+s)
        for k,v in(('val','single'),('sz','4'),('space','0'),('color','B8C4D3')): x.set(qn('w:'+k),v)
        bd.append(x)
    tp.append(bd)
    e=OxmlElement('w:tblLayout');e.set(qn('w:type'),'fixed');tp.append(e)
    if wide: ws=[4.6]+[(W-4.6)/(nc-1)]*(nc-1)
    else:
        m=[min(max(max(len(r[i]) for r in L),max([len(x) for r in L for x in r[i].split(' ')]+[1])*1.25,7),46) for i in range(nc)]
        ws=[W*x/sum(m) for x in m]
    g=t._tbl.tblGrid
    for gc,x in zip(g.findall(qn('w:gridCol')),ws): gc.set(qn('w:w'),str(int(x*567)))
    for i,r in enumerate(t.rows):
        tr=r._tr.get_or_add_trPr(); e=OxmlElement('w:cantSplit'); tr.append(e)
        if i==0 and tr.find(qn('w:tblHeader')) is None: tr.append(OxmlElement('w:tblHeader'))
        boldrow=i>0 and r.cells[0].paragraphs[0].runs and all(x.bold for x in r.cells[0].paragraphs[0].runs if x.text.strip()) and nc>2
        for j,c in enumerate(r.cells):
            c.width=int(ws[j]*360000)
            if i==0: shade(c,'1B365D')
            elif boldrow: shade(c,'E8EEF5')
            for p in c.paragraphs:
                p.paragraph_format.space_before=p.paragraph_format.space_after=Pt(2)
                if i<len(t.rows)-1 and len(t.rows)<16: p.paragraph_format.keep_with_next=True
                for x in p.runs:
                    x.font.size=Pt(7.5 if wide else (8.5 if nc>5 else 9))
                    if i==0: x.font.bold=True; x.font.color.rgb=RGBColor(255,255,255)
s=d.sections[0]
s.page_width,s.page_height=Cm(21),Cm(29.7)
s.left_margin=s.right_margin=Cm(2);s.top_margin=s.bottom_margin=Cm(2)
for t in d.tables: fix(t,25.7 if len(t.columns)>10 else 17,len(t.columns)>10)
# sections paysage
import copy
def brk(marker,land):
    p=[x for x in d.paragraphs if marker==x.text.strip()][0]
    sp=copy.deepcopy(d.element.body.sectPr)
    pg=sp.find(qn('w:pgSz'))
    a,b=str(int(21*567)),str(int(29.7*567))
    pg.set(qn('w:w'),b if land else a);pg.set(qn('w:h'),a if land else b)
    if land: pg.set(qn('w:orient'),'landscape')
    for r in list(p.runs): r._r.getparent().remove(r._r)
    p.paragraph_format.space_after=Pt(0)
    p._p.get_or_add_pPr().append(sp)
# pied de page avant copie des sections
f=s.footer.paragraphs[0]; f.text='TOPPIX PRODUCTION — Plan d\'affaires régie 4K — Confidentiel — page '
for k,tx in(('begin',None),(None,'PAGE'),('end',None)):
    r=f.add_run()
    if k: e=OxmlElement('w:fldChar');e.set(qn('w:fldCharType'),k)
    else: e=OxmlElement('w:instrText');e.text=tx
    r._r.append(e)
for r in f.runs: r.font.size=Pt(8); r.font.color.rgb=RGBColor(0x66,0x66,0x66)
brk('PAYSAGE_DEBUT',False);brk('PAYSAGE_FIN',True)
# résumé : saut de page
for p in d.paragraphs:
    if p.style.name=='Heading 1' and p.text.startswith(('1.','2.')): p.paragraph_format.page_break_before=True
for p in d.paragraphs:
    nx=p._p.getnext()
    if nx is not None and nx.tag==qn('w:tbl') and p.text.strip():
        p.paragraph_format.keep_with_next=True
        p.paragraph_format.space_after=Pt(6)
    if p.text.startswith(('8.2 ','9. ','10. ','7. Inv')) and p.style.name.startswith('Heading'): p.paragraph_format.page_break_before=True
# sommaire statique après la date
hs=[p.text for p in d.paragraphs if p.style.name=='Heading 1']
a=[p for p in d.paragraphs if p.text.startswith('Conventions de lecture')][0]
def ins(tx,sz,bold=False,col=None):
    q=a.insert_paragraph_before(tx); q.paragraph_format.space_after=Pt(3); r=q.runs[0]; r.font.size=Pt(sz); r.font.bold=bold
    if col: r.font.color.rgb=col
    return q
ins('Sommaire',14,True,NAVY).paragraph_format.space_before=Pt(36)
for h in hs: ins(h,11)
a.paragraph_format.space_before=Pt(30)
d.save('Plan_affaires_TOPPIX_regie_4K.docx')

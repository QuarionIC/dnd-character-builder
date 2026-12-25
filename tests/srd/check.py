"""Compares every "Official SRD text" entry on the site with two independent copies of the SRD, word by word.

  mkdir srd && cd srd
  git clone --depth 1 https://github.com/springbov/dndsrd5.2_markdown
  git clone --depth 1 https://github.com/downfallx/dnd-5e-srd-markdown
  git clone --depth 1 https://github.com/BTMorton/dnd-5e-srd
  git clone --depth 1 https://github.com/OldManUmby/DND.SRD.Wiki
  python3 tests/srd/check.py path/to/srd ["spell@14"]

A line is printed only when both copies agree with each other and differ from the site. What is left are layout differences:
prerequisite and cost lines, table captions, and entries where the site shows one variant of an item the SRD lists in a group.
"""
import json,re,glob,subprocess,unicodedata,sys,os,difflib,collections
def cl(s):
    s=unicodedata.normalize('NFKC',s).replace('’',"'").replace('‘',"'").replace('“','"').replace('”','"').replace('—',' - ').replace('–','-').replace('−','-').replace('×','x').replace('½','1/2')
    s=re.sub(r'\[([^\]]*)\]\([^)]*\)',r'\1',s); s=re.sub(r'<[^>]+>',' ',s); s=re.sub(r'\[\[([^\]|]*\|)?([^\]]*)\]\]',r'\2',s); return s
nk=lambda s:re.sub(r'[^a-z0-9]','',re.sub(r'^level \d+: *','',cl(s).lower()))
W=lambda s:re.findall(r'[a-z0-9+]+',re.sub(r"'",'',cl(s).lower()))
def secs(files):
    D=collections.defaultdict(list)
    for f in sorted(files):
        L=open(f,encoding='utf-8-sig').read().split('\n'); H=[]
        for i,l in enumerate(L):
            m=re.match(r'^(#+)\s*(.*?)\s*#*$',l)
            if m: H.append((i,len(m[1]),re.sub(r'[*_]','',m[2])))
        up=[]
        for j,(i,lv,t) in enumerate(H):
            up=[u for u in up if u[0]<lv]
            e=next((h[0] for h in H[j+1:] if h[1]<=lv),len(L)); e1=H[j+1][0] if j+1<len(H) else len(L)
            path=' / '.join([f.split('/')[-1]]+[u[1] for u in up]); up.append((lv,t))
            D[nk(t)].append((path,'\n'.join(L[i+1:e]),'\n'.join(L[i+1:e1])))
        # bold run-in headings  ***Name.*** text  /  **Name.** text
        for i,l in enumerate(L):
            m=re.match(r'^\s*(?:[-*] )?(?:\*\*\*|\*\*_|_\*\*|\*\*)([^*_]{3,60}?)[.:]?(?:\*\*\*|_\*\*|\*\*_|\*\*)[.:]?\s*(.*)$',l)
            if m:
                k=i+1; b=[m[2]]
                while k<len(L) and not re.match(r'^\s*(#|(?:[-*] )?(\*\*\*|\*\*_|_\*\*|\*\*)[^*_]{3,60}[.:])',L[k]): b.append(L[k]); k+=1
                D[nk(m[1])].append((f.split('/')[-1]+' ~',"\n".join(b),m[2]))
    return D
R=os.path.join(sys.argv[1] if len(sys.argv)>1 else 'srd',''); g=lambda p:glob.glob(R+p,recursive=True)
REF={'24':[secs(g('dndsrd5.2_markdown/src/**/*.md')),secs(g('dnd-5e-srd-markdown/*.md'))],'14':[secs(g('dnd-5e-srd/markdown/*.md')),secs(g('DND.SRD.Wiki/**/*.md'))]}
def strip_spell(b):
    b=cl(b); m=list(re.finditer(r'\*{0,2}_?Duration:?_?\*{0,2}:?[^\n]*\n',b)); b=b[m[0].end():] if m else b
    return b
def diff(a,b):
    A,B=W(a),W(b); s=difflib.SequenceMatcher(None,A,B,autojunk=False); out=[]
    for op,i1,i2,j1,j2 in s.get_opcodes():
        if op=='equal' or ''.join(A[i1:i2])==''.join(B[j1:j2]): continue
        out.append((' '.join(A[i1:i2]),' '.join(B[j1:j2]),' '.join(A[max(0,i1-4):i1])))
    return s.ratio(),out
if __name__=='__main__':
    O=json.loads(subprocess.check_output(['node',os.path.join(os.path.dirname(os.path.abspath(__file__)),'list.mjs')]))
    want=sys.argv[2] if len(sys.argv)>2 and sys.argv[2]!='-d' else ''; seen=set(); nr=[]; cnt=collections.Counter()
    for ed,k,n,x,alt in O:
        if want and not re.match(want,k+'@'+ed): continue
        if (ed,n,x) in seen: continue
        seen.add((ed,n,x)); cnt[k.split()[0]+ed]+=1
        res=[]
        for D in REF.get(ed,[]):
            c=[z for nm in [n]+alt for z in D.get(nk(nm),[])]; bst=None
            for p,b,b1 in c:
                for q in {b,b1}:
                    q=strip_spell(q) if k=='spell' else re.sub(r'^\s*[*_]+[^\n]*[*_]+\s*\n','',q) if re.match('item|feat|list',k) else q
                    r,d=diff(x,q); 
                    if bst is None or r>bst[0]: bst=(r,d,p)
            res.append(bst)
        ok=[r for r in res if r]
        if not ok: nr.append(f'{k}@{ed} {n}'); continue
        if any(not r[1] for r in ok): continue
        # differences both copies share
        common=[d for d in ok[0][1] if len(ok)<2 or any(d[:2]==e[:2] for e in ok[1][1])]
        if not common and len(ok)>1: cnt['copies disagree']+=1; print('  DIS',k,ed,n,'A:',ok[0][1][:3],'B:',ok[1][1][:3]) if '-d' in sys.argv else 0; continue
        print(f'{k}@{ed} | {n} | {max(r[0] for r in ok):.2f}'+(' (1 copy)' if len(ok)<2 else ''),'||',' ;; '.join(f'…{c[-28:]} [{a[:160]}] → [{b[:160]}]' for a,b,c in common[:6]))
    print(dict(cnt)); print('NO SECTION',len(nr),'; '.join(nr)[:3000])

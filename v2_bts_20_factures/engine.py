R=lambda x:int(round(x))
PK=['P1','P2','P3','P4']
PRICE=dict(P1=2900,P2=5500,P3=4800,P4=1900)
CREW=dict(P1=1260,P2=1630,P3=1510,P4=300)
EXT=dict(P1=360,P2=700,P3=680,P4=120)
M1=dict(P1=[0,1,1,0,0,1,1,1,1,1,0,1],P2=[0,0,0,1,2,0,0,0,0,0,0,0],P3=[0,0,1,0,0,1,0,1,0,0,0,1],P4=[1,0,0,1,1,0,1,0,1,0,0,0])
DAYS=[dict(P1=8,P2=3,P3=4,P4=5),dict(P1=11,P2=5,P3=6,P4=8),dict(P1=15,P2=6,P3=8,P4=11),dict(P1=17,P2=8,P3=10,P4=13),dict(P1=19,P2=9,P3=11,P4=15)]
COLL=dict(P1={1:.6,2:.4},P2={0:.3,3:.7},P3={2:.4,3:.6},P4={0:.5,1:.5})
EUR=29451.62; FX=3.3103
OPT=.05; OPTC=.40; TV=.19; INFL=.056; PINF=.03; TMM=6.99
FIX=dict(ger=0,ass=3600,net=1500,loc=2400,mkt=4000,cpt=2400,div=1500)
GER=[0,6000,12000,15000,18000]
MAINT=[2000,3000,4500,6000,7500]
FIXVAT=['net','loc','mkt','cpt','div','maint']
def loan(P,rate,n,grace):
    i=rate/12;m=n-grace;a=P*i/(1-(1+i)**-m);b=P;out=[]
    for k in range(n):
        it=R(b*i); cap=0 if k<grace else (b if k==n-1 else R(a)-it); b-=cap; out.append((it,cap,b))
    return out
def run(vol=1,price=1,fx=1,delay=0,crew=1,P=135000,rate=.05,n=120,grace=12,eq=15000,cc=15000,gf=1,mk=1):
    ttc=R(EUR*FX*fx*1.45); capex=R(ttc/1.19); vc=ttc-capex
    res=max(0,150000-ttc); rht=R(res/1.19); vr=res-rht
    L=loan(P,rate,n,grace) if P else [(0,0,0)]*60
    N=75; inc={k:[0]*N for k in ['ht','vatw','wh','crew','extp']}
    ar=0;vat=vc+vr   # vat>0 = credit
    cash=P+eq+cc-ttc-res; ap=0;prepaid=0;wht=0;isdue=0;debt=P;ret=0
    rec=[0]*N;recw=[0]*N;recv=[0]*N; ann=[];mon=[];carry=0; imm=capex; trough=(cash,0)
    # déclaration de TVA: montant du mois payé le mois suivant
    vdue=0
    cum0=cash
    for y in range(5):
        A=dict(ca={},crew={},ext={},fix={},opt=0,optc=0,int=0,cap=0,days={}); c0=cash; bfr0=ar+vat-vdue+prepaid+wht-isdue-ap
        infl=(1+INFL)**y; pi=(1+PINF)**y; retvar=0
        fixv={k:R(v*infl) for k,v in FIX.items()}; fixv['maint']=R(MAINT[y]); fixv['ger']=R(GER[y]*gf); fixv['mkt']=R(fixv['mkt']*mk)
        for m in range(12):
            t=y*12+m; mo=dict(enc=0,crew=0,ext=0,sal=0,ass=0,tva=0,isp=0,int=0,cap=0,days=0,ca=0)
            htm=0; extm=0; crewm=0
            for p in PK:
                d=M1[p][m]*DAYS[y][p]/DAYS[0][p]*vol
                ht=R(d*PRICE[p]*pi*price); o=R(ht*OPT); cw=R(d*CREW[p]*infl*crew); ex=R(d*EXT[p]*infl)
                oc=R(R(d*PRICE[p]*(1+PINF)**y)*OPT*OPTC) if price!=1 else R(o*OPTC)
                A['ca'][p]=A['ca'].get(p,0)+ht; A['crew'][p]=A['crew'].get(p,0)+cw; A['ext'][p]=A['ext'].get(p,0)+ex
                A['opt']+=o;A['optc']+=oc; A['days'][p]=A['days'].get(p,0)+d
                b=ht+o; tva=R(b*TV); tt=b+tva; ar+=tt; vat-=tva
                left=tt
                ks=sorted(COLL[p].items())
                for q,(k,s) in enumerate(ks):
                    a=left if q==len(ks)-1 else R(tt*s); left-=a
                    kk=t+k+(delay if k else 0); rec[kk]+=a; recw[kk]+=R(a*.03)
                    if p=='P3': recv[kk]+=R(a*TV/(1+TV)*.25)
                htm+=b; crewm+=cw; extm+=ex+oc; mo['days']+=d
            # encaissements nets de retenues
            e=rec[t]; w=recw[t]; v=recv[t]; ar-=e; cash+=e-w-v; wht+=w; vat+=v; mo['enc']=e-w-v; mo['ca']=htm
            cash-=crewm; mo['crew']=crewm
            # charges fixes
            def part(v): return v//12+(1 if m<v%12 else 0)
            s=part(fixv['ger']); cash-=s; mo['sal']=s
            fv=sum(part(fixv[k]) for k in FIXVAT)
            if m==0: cash-=fixv['ass']; prepaid+=fixv['ass']; mo['ass']=fixv['ass']
            prepaid-=part(fixv['ass'])
            tcl=R(htm*1.19*.002)
            A['tcl']=A.get('tcl',0)+tcl
            buy=extm+fv; vb=R(buy*TV); vat+=vb
            cash-=ap; mo['ext']=ap; ap=buy+vb+tcl
            # TVA
            cash-=vdue; mo['tva']=vdue; vdue=0
            if vat<0: vdue=-vat; vat=0
            if m==2 and isdue: cash-=isdue; mo['isp']=isdue; isdue=0
            it,cp,_=L[t] if t<len(L) else (0,0,0)
            cash-=it+cp; debt-=cp; mo['int']=it;mo['cap']=cp; A['int']+=it;A['cap']+=cp
            mo['cash']=cash; mon.append(mo)
            if cash<trough[0]: trough=(cash,t+1)
        A['fix']=fixv
        CA=sum(A['ca'].values())+A['opt']; CD=sum(A['crew'].values())+sum(A['ext'].values())+A['optc']
        start=rht if y==0 else 0
        ebe=CA-CD-sum(fixv.values())-A['tcl']-start
        dep=capex//5 if y<4 else capex-4*(capex//5); imm-=dep
        rex=ebe-dep; rai=rex-A['int']
        mt=R(max(CA*1.19*.002,500))
        base=max(rai-carry,0); carry=max(carry-rai,0); IS=max(R(base*.20),mt); css=max(R(base*.03),400); tax=IS+css
        net=rai-tax; ret+=net
        use=min(wht,tax); wht-=use; isdue=tax-use
        A.update(carry=carry,CA=CA,CD=CD,MB=CA-CD,FX=sum(fixv.values()),start=start,ebe=ebe,dep=dep,rex=rex,rai=rai,IS=IS,css=css,tax=tax,net=net,caf=net+dep,cash=cash,dcash=cash-c0,ar=ar,vat=vat,vdue=vdue,wht=wht,isdue=isdue,ap=ap,debt=debt,imm=imm,ret=ret)
        A['bfr']=ar+vat+wht-vdue-isdue-ap; A['cfads']=ebe-tax+start*0; A['dscr']=(ebe-tax)/(A['int']+A['cap']) if A['int']+A['cap'] else 0
        assert imm+ar+vat+wht+prepaid+cash==eq+cc+ret+debt+ap+vdue+isdue,(y,)
        # seuil
        fc=A['FX']+A['tcl']+start+dep+A['int']; A['be']=fc/((CA-CD)/CA); A['bed']=fc/((CA-CD)/sum(A['days'].values())); A['fc']=fc
        ann.append(A)
    # flux projet (HT, hors financement)
    fl=[-(capex+rht)]; pb=0; cy=0
    for y,A in enumerate(ann):
        nop=A['rex']+(0 if y else 0); tx=R(max(nop-cy,0)*.23); cy=max(cy-nop,0); b=A['bfr']; 
        # BFR hors TVA initiale (l'investissement est exprimé HT)
        fl.append([A['ebe']+A['start'],tx,b]) 
    b0=0; f=[fl[0]]; det=[]
    # BFR d'exploitation = créances - fournisseurs - TVA nette hors crédit initial : approché par clients - fournisseurs
    for y,A in enumerate(ann):
        w=A['ar']-A['ap']; dv=w-b0; b0=w
        rv=(R(capex*.10*(1-.23))+w) if y==4 else 0
        x=A['ebe']+A['start']-fl[y+1][1]-dv+rv; f.append(x); det.append((A['ebe']+A['start'],fl[y+1][1],dv,rv,x))
    npv=lambda r:sum(x/(1+r)**k for k,x in enumerate(f))
    lo,hi=-.9,5
    for _ in range(200):
        md=(lo+hi)/2
        if npv(md)>0: lo=md
        else: hi=md
    c=f[0];pb=None
    for k in range(1,6):
        if c+f[k]>=0 and pb is None: pb=k-1+(-c)/f[k]
        c+=f[k]
    return dict(ann=ann,mon=mon,trough=trough,ttc=ttc,capex=capex,vc=vc,res=res,rht=rht,vr=vr,f=f,det=det,npv=npv(.14),irr=lo,pb=pb,L=L,cum0=cum0)
if __name__=='__main__':
    def show(r,t):
        print('==',t,r['ttc'],r['res'],'trough',r['trough'],'VAN',R(r['npv']),'TRI %.1f'%(r['irr']*100),'pb',r['pb'])
        for A in r['ann']: print({k:(round(A[k],2) if isinstance(A[k],float) else A[k]) for k in ['CA','CD','FX','ebe','int','rai','tax','net','caf','cap','dscr','cash','ar','vat','vdue','wht','isdue','bfr','be','bed']})
    r=run();show(r,'base');print([m['cash'] for m in r['mon'][:24]]);print(r['f'],r['det'])
    show(run(vol=.75,price=.9,fx=1.05),'prudent');show(run(vol=1.15,price=1.05,fx=.97),'opt')
    show(run(P=90000,eq=60000,rate=.11),'A');
    show(run(delay=2),'delay+60')

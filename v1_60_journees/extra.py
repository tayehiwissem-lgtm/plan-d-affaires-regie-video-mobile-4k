from engine import *
B=run()
sc={'Prudent':run(vol=.75,price=.9,fx=1.05),'Réaliste':B,'Optimiste':run(vol=1.15,price=1.05,fx=.97)}
one=[('Base réaliste',B),('Journées −20 %',run(vol=.8)),('Tarifs −10 %',run(price=.9)),('Cachets +15 %',run(crew=1.15)),('EUR/TND +6 % (3,5089)',run(fx=1.06)),('Retard clients +60 jours',run(delay=2)),('Journées −20 % et retard +60 j',run(vol=.8,delay=2))]
def lease(V=118795,dp=.20,rate=.13,n=48,vr=.01):
    f=V-R(V*dp); i=rate/12; res=R(V*vr); a=(f-res/(1+i)**n)*i/(1-(1+i)**-n); return R(V*dp),f,a,res
if __name__=='__main__':
    for n,r in list(sc.items())+one: print(n,'cap min',r['trough'],'VAN',R(r['npv']),'TRI %.1f'%(r['irr']*100),r['pb'],[ (A['CA'],A['ebe'],A['net'],round(A['dscr'],2),round(A['bed'],1),A['cash']) for A in r['ann'][:3]])
    print(lease())
    for P,rt in((90000,.11),(105000,.105),(105000,.075)):
        L=loan(P,rt,60,6);print(P,rt,sum(x[0] for x in L),L[0],L[6],[sum(x[0]+x[1] for x in L[k*12:k*12+12]) for k in range(5)])
    # seuils volume
    for tgt,lab in((1,'DSCR An2=1'),):
        lo,hi=.4,1
        for _ in range(30):
            m=(lo+hi)/2
            if run(vol=m)['ann'][1]['dscr']>1: hi=m
            else: lo=m
        print(lab,hi)

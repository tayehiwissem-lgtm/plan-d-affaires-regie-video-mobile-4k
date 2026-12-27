import engine
from engine import *
from extra import B,sc,one,lease
def n(x,d=0):
    s=f"{abs(x):,.{d}f}".replace(',','\u00a0').replace('.',',')
    return ('−' if (x<0 and float(f'{abs(x):.{d}f}')!=0) else '')+s
def T(h,rows,al=None):
    al=al or 'l'+'r'*(len(h)-1)
    f=lambda r:'| '+' | '.join(n(c) if isinstance(c,int) else str(c) for c in r)+' |'
    return '\n'.join([f(h),'|'+'|'.join('---:' if a=='r' else ':---' for a in al)+'|']+[f(r) for r in rows])
b=lambda s:f'**{n(s) if isinstance(s,int) else s}**'
def tot(l,v): return [b(l)]+[b(x) for x in v]
A=B['ann'];a1,a2,a3,a4,a5=A
Y=['An 1','An 2','An 3']; NM=dict(P1='Pack 1 Conférence 4K',P2='Pack 2 Concert 4K60',P3='Pack 3 Institutionnel/ONG',P4='Pack 4 Location B2B')
g=lambda k,m=3:[x[k] for x in A[:m]]
pc=lambda x,d=1:n(x*100,d)+' %'
O=[];w=O.append
P=sc['Prudent'];Q=sc['Optimiste']
# Prudent + mesures
sv=dict(engine.FIX); engine.FIX.update(ger=9000,mkt=3000); PM=run(vol=.75,price=.9,fx=1.05,crew=.85); engine.FIX.clear(); engine.FIX.update(sv)
print('PM',PM['trough'],[(x['CA'],x['ebe'],x['net'],round(x['dscr'],2),x['cash']) for x in PM['ann']],R(PM['npv']),PM['irr'],PM['pb'])
# ---------- lots
lots=[('Lot 1 — 2 caméras fixes 4K60 et liaisons PoE++',[('2× Blackmagic Studio Camera 4K Pro G2',3092.60,3711.12),('1× Lumix G X Vario PZ 14-42 mm f/3.5-5.6',286.67,344.00),('1× Lumix G X Vario PZ 45-175 mm f/4-5.6',354.57,425.48),('2× Blackmagic Zoom Demand',398.33,478.00),('2× Blackmagic Focus Demand',415.00,498.00),('2× Blackmagic Studio Converter',1865.00,2238.00),('2× Tourets Cat6A S/FTP 50 m etherCON (est.)',283.33,340.00)]),
('Lot 2 — 2 caméras portées sur Ronin, 4K60 sans fil',[('2× Micro Studio Camera 4K G2',1739.00,2086.80),('2× OM System M.Zuiko 12-40 mm f/2.8 PRO II',1405.85,1687.02),('2× DJI RS 4 Pro Combo',1831.67,2198.00),('2× Hollyland Pyro Ultra (1 TX + 1 RX)',2158.33,2590.00),('2× Micro Converter SDI to HDMI 12G',242.52,291.02),('2× Micro Converter HDMI to SDI 12G',204.92,245.90),('2× Cages 8Sinn',304.10,364.92),('2× Moniteurs 5" HDMI (est.)',416.67,500.00),('4× Batteries SmallRig VB99',587.70,705.24),('2× Kits V-Mount, D-Tap, BNC, HDMI (est.)',250.00,300.00)]),
('Lot 3 — Régie, encodage, enregistrement, monitoring',[('1× ATEM Television Studio 4K8',5093.86,6112.63),('1× ATEM Micro Camera Panel',487.50,585.00),('1× Blackmagic Streaming Encoder 4K',532.50,639.00),('1× SmartView 4K G3',1165.00,1398.00),('1× Écran multiview UHD 43–50" (est.)',450.00,540.00),('2× SSD Samsung T7 Shield 2 To',400.00,480.00),('1× UltraStudio 4K Mini',857.50,1029.00)]),
('Lot 4 — Intercom sans fil',[('1× Hollyland Solidcom C1 Pro-6S',1729.00,2074.80)]),
('Lot 5 — Énergie, flight cases, câblage',[('1× Onduleur rack 2U 1500 VA (est.)',500.00,600.00),('1× Flight case régie, 2 malles, brassage, 2 enrouleurs (est.)',2400.00,2880.00)])]
LS=[(l,round(sum(x[1] for x in it),2),round(sum(x[2] for x in it),2)) for l,it in lots]
assert [x[1] for x in LS]==[6695.50,9140.76,8986.36,1729.00,2900.00],LS
assert [x[2] for x in LS]==[8034.60,10968.90,10783.63,2074.80,3480.00],LS
assert round(sum(x[1] for x in LS),2)==29451.62 and round(sum(x[2] for x in LS),2)==35341.93
# DT par lot (TTC et HT), arrondi au dernier lot
dt=[R(x[1]*FX*1.45) for x in LS]; dt[1]+=141366-sum(dt); dh=[R(x/1.19) for x in dt]; dh[1]+=118795-sum(dh)
CC=25000
cachM1=a1['CD']
# ---------- document
w(f"""---
title: "Plan d'affaires — Régie vidéo mobile 4K60"
subtitle: "Ste TOPPIX PRODUCTION S.U.A.R.L. — Dossier de financement bancaire / leasing"
author: "Porteur du projet : Mohamed Wissem Tayahi, Fondateur & Gérant"
date: "Tunis, décembre 2026"
lang: fr
---

**Conventions de lecture.** Montants en dinars tunisiens (DT), arrondis au dinar. L'exploitation et la rentabilité sont exprimées **HT** ; l'investissement initial et la trésorerie sont exprimés **TTC**. La TVA (19 %) payée à l'achat est récupérable par la société assujettie. **An 1 = 12 mois d'exploitation, d'avril 2027 à mars 2028**, à recaler sur les exercices civils par l'expert-comptable. Le signe **[H]** marque une hypothèse à valider ; elles sont toutes regroupées en annexe A.

**Périmètre.** Le prévisionnel porte sur la **seule activité « régie 4K »**, isolée du reste de la société. Il ne remplace pas les états financiers des trois derniers exercices, que la banque demandera (annexe C).
""")
w(f"""# 1. Executive Summary

**Le projet.** TOPPIX PRODUCTION acquiert une régie mobile 4K60 complète : 4 caméras Blackmagic (2 fixes, 2 sur stabilisateurs Ronin sans fil), mélangeur 8 entrées 12G-SDI, encodage redondant et intercom. La société sous-traite aujourd'hui ce maillon ; elle l'internalise pour récupérer la marge, maîtriser la qualité et ouvrir une activité de location B2B.

**L'avantage.** Actif depuis 2014 dans l'événementiel (TOPPIX COM&EVENTS) et 2020 dans la production, le porteur dispose déjà du réseau, des compétences son/lumière/scénographie et d'une partie du matériel. Les forfaits live publiés à Tunis se situent autour de 1 700 à 2 000 DT HT pour 2 à 3 caméras. L'offre TOPPIX se place **au-dessus** de ce marché, sur la 4K, les caméras mobiles et la fiabilité, sans chercher à concurrencer le premier prix.

**L'investissement.** 150 000 DT TTC, plafond ferme : 141 366 DT de matériel livré et dédouané, 8 634 DT de réserve.

**La demande de financement.**

- Crédit à moyen terme de **105 000 DT** (70 %) sur 60 mois, dont 6 mois de franchise en capital, à 10,5 % l'an [H].
- **Facilité de caisse de 30 000 DT**, non utilisée dans le scénario réaliste, comme filet contre les retards de paiement.
- Apport du porteur : **45 000 DT** (30 %) sur l'investissement, plus **25 000 DT** en compte courant bloqué pour le fonds de roulement, hors enveloppe des 150 000 DT.
""")
w(T(['Chiffres clés (scénario réaliste, DT HT)']+Y,[
 ['Journées facturées']+[R(sum(x['days'].values())) for x in A[:3]],
 ["Chiffre d'affaires"]+g('CA'),['EBE']+g('ebe'),['Résultat net']+g('net'),["Capacité d'autofinancement"]+g('caf'),
 ['Service de la dette (capital + intérêts)']+[x['int']+x['cap'] for x in A[:3]],
 ['Couverture de la dette (DSCR)']+[n(x['dscr'],2) for x in A[:3]],
 ['Trésorerie de fin de période']+g('cash')]))
w(f"""
| Rentabilité du projet | Valeur |
|:---|---:|
| Point mort An 1 | {n(a1['be'])} DT, soit {n(a1['bed'],1)} journées sur 60 prévues |
| Point mort An 2 | {n(a2['be'])} DT, soit {n(a2['bed'],1)} journées sur 72 prévues |
| Délai de récupération | {n(B['pb'],1)} ans |
| VAN à 14 % sur 5 ans | {n(B['npv'])} DT |
| TRI sur 5 ans | {pc(B['irr'])} |

**Ce que le prêteur doit savoir.** La marge de sécurité de l'An 1 est mince : {n(60-a1['bed'],1)} journées au-dessus du point mort. Le dossier supporte une baisse de 20 % des journées, **ou** de 10 % des tarifs, avec une dette toujours couverte, au prix d'une perte comptable la première année. Il ne supporte pas sans réaction les trois chocs cumulés du scénario prudent (§ 9) : des mesures correctrices sont donc prévues et chiffrées. Le volume de 60 journées doit être étayé par des lettres d'intention avant la signature du crédit.
""")
w("""# 2. Présentation de l'entreprise et positionnement

| Élément | Description |
|:---|:---|
| Raison sociale | Ste TOPPIX PRODUCTION S.U.A.R.L. |
| Gérant | Mohamed Wissem Tayahi, fondateur |
| Localisation | Jardin d'El Menzah / El Manar, Tunis |
| Site web | www.toppixproduction.com |
| Antériorité | 2014 (TOPPIX COM&EVENTS), 2020 (TOPPIX PRODUCTION) |
| Métiers | Production audiovisuelle, événementiel clé en main, live streaming, sonorisation, éclairage, scénographie |

**Atouts déjà en place**

- Clientèle et partenaires acquis sur 12 ans d'événementiel.
- Offre complète son + lumière + scène : la régie vidéo est le chaînon manquant, pas un nouveau métier.
- Matériel existant réutilisé : 2 trépieds fluides professionnels et 1 station PC sous OBS Studio.

**Synergie avec TOPPIX COM&EVENTS**

| TOPPIX COM&EVENTS apporte | TOPPIX PRODUCTION apporte |
|:---|:---|
| Événements déjà vendus nécessitant une captation | Régie disponible à coût maîtrisé |
| Son, lumière, scénographie | Image, diffusion, enregistrement |
| Relation client et logistique | Contenus réutilisables pour la vente |

Les prestations entre les deux entités devront être facturées à des conditions de marché et documentées.

**Proposition de valeur.** Un interlocuteur unique, une régie 4K autonome avec deux caméras mobiles sans fil, une double chaîne d'encodage et d'enregistrement, et une facturation conforme aux exigences des donneurs d'ordre publics et internationaux.

**Effet de l'internalisation**
""")
own=[a1['dep'],a1['int'],FIX['ass'],MAINT[0]]
w(T(['Coût de possession de la régie, An 1 (DT HT)','Montant'],[['Amortissement',own[0]],['Intérêts',own[1]],['Assurance',own[2]],['Maintenance',own[3]],tot('Total annuel',[sum(own)]),['**Coût par journée (60 journées)**',b(R(sum(own)/60))]]))
w(f"""
Une régie équivalente louée à l'extérieur est valorisée à 1 900 DT HT/jour, soit notre propre tarif du Pack 4 [H]. L'écart est d'environ **{n(1900-R(sum(own)/60))} DT par journée**. À ce prix, la possession devient préférable à la location dès **{n(sum(own)/1900,0)} journées par an**. Les factures de sous-traitance 2024-2026 permettront de remplacer cette hypothèse par le coût réel.

# 3. Étude de marché

## 3.1 Demande par segment

Il n'existe pas, à notre connaissance, de statistique publique fiable sur la taille du marché tunisien de la captation événementielle. Le plan est donc construit **par le bas**, à partir d'un nombre de journées atteignable, et non d'une part de marché théorique.

| Segment | Besoin | Critère d'achat | Saison | Paiement [H] |
|:---|:---|:---|:---|:---|
| Corporate, congrès | Conférences hybrides, AG, lancements | Fiabilité, image de marque | Sept.–déc., mars–juin | 30–60 j |
| Institutionnel, ONU, ONG | Multilingue, archivage, conformité | Dossier administratif, références | Oct.–déc., mai–juin | 60–90 j et plus |
| Culture, concerts, festivals | Captation dynamique, écrans géants | Réactivité, caméras mobiles | Juillet–août | Acompte puis 90 j |
| Sport | Direct multicaméra, ralentis | Robustesse, coût | Sept.–juin | 30–90 j |
| Agences et prestataires (B2B) | Renfort de régie | Disponibilité, prix net | Toute l'année | Comptant–30 j |

**Tendances favorables**

- Les agendas culturels en ligne recensent plusieurs dizaines de festivals et événements par an ; l'un d'eux en liste 64 pour 2026 (source touristique, non officielle).
- La Tunisie a relancé la promotion du tourisme d'affaires (MICE), avec un positionnement plus fort sur l'incentive et les meetings que sur les très grands congrès.
- L'événement hybride installe le streaming dans les cahiers des charges.

**Prudence sur la 4K.** La majorité des diffusions restent en HD. La 4K se vend surtout par ses usages concrets : archivage, recadrage en post-production, grands écrans, contenus réutilisables. Une prestation HD peut être servie avec le même matériel.

## 3.2 Concurrence et prix observés

| Repère public (décembre 2026) | Contenu annoncé | Prix |
|:---|:---|---:|
| L'boita36 | Live 2 caméras + régie + techniciens | 1 700 DT HT |
| L'boita36 | Live 3 caméras + régie + techniciens | 2 000 DT HT |
| Delphiprod | Diffusion en direct, « dès » | 2 000 DT HT |
| L'boita36 / 5sens | Journée de cadreur, matériel inclus | env. 700 DT |

Prix relevés par recherche web, à confirmer par des devis. Trois familles de concurrents ressortent :

1. **Indépendants et petites équipes HD** : prix bas, peu de redondance.
2. **Agences de production** : bonne image, régie souvent louée. Ce sont aussi nos clients potentiels du Pack 4.
3. **Prestataires broadcast et chaînes** : moyens lourds, coût élevé, peu adaptés au format 1 jour.

TOPPIX vise l'espace entre (1) et (3).

## 3.3 Analyse SWOT

| Forces | Faiblesses |
|:---|:---|
| 12 ans d'événementiel, réseau actif | Une seule régie : pas de double date possible |
| Offre intégrée son, lumière, vidéo | Dépendance à la disponibilité du gérant |
| Coût de possession inférieur à la location | Références 4K à constituer |
| Double encodage et double enregistrement | Équipe technique externe |

| Opportunités | Menaces |
|:---|:---|
| Avantages LF 2026 sur le matériel audiovisuel | Retards de paiement publics |
| Hybridation des congrès et formations | Guerre des prix sur le live HD |
| Agences sans régie propre | Hausse de l'euro et des prix matériel |
| Prise en charge partielle des intérêts PME (si éligible) | Spectre radio saturé en salle |

# 4. Offre commerciale et grille tarifaire (DT HT)

""")
mg=[]
for p in PK:
    c=CREW[p]+EXT[p]; mg.append([NM[p],PRICE[p],CREW[p],EXT[p],PRICE[p]-c,pc((PRICE[p]-c)/PRICE[p],0)])
w("""| Pack | Contenu | Équipe | Tarif jour |
|:---|:---|:---|---:|
| **1. Conférence / Webinaire 4K** | 3 caméras (2 fixes, 1 Ronin), titrage, 1 à 2 plateformes, enregistrement master | 5 personnes | **2 900** |
| **2. Concert / Festival 4K60** | 4 caméras dont 2 Ronin, sortie écran géant, live, double enregistrement | 7 personnes | **5 500** |
| **3. Institutionnel / ONG clé en main** | 4 caméras, habillage aux normes du bailleur, gestion du canal d'interprétation, replay, rapport de diffusion | 6 personnes | **4 800** |
| **4. Location B2B encadrée** | Régie et 4 caméras, 1 technicien TOPPIX obligatoire, caution et assurance | 1 personne | **1 900** |

Journée de 10 heures sur le Grand Tunis, montage compris. Heure supplémentaire : 10 % du tarif. Hors Grand Tunis : transport et hébergement sur devis. Le dry-hire **sans** technicien n'est pas proposé la première année, pour protéger le matériel nanti.

**Marge unitaire par journée, An 1 [H]**
""")
w(T(['Pack','Tarif','Cachets','Transport, data, divers','Marge','Taux'],mg))
w("""
| Option | Tarif HT |
|:---|---:|
| Agrégation 4G/5G multi-opérateurs | 350 / jour |
| Enregistrement multipiste (isolé par caméra) | 250 / jour |
| Post-production express (livraison 48 h) | 450 / forfait |
| Diffusion multiplateforme supplémentaire | 150 / jour |
| Son, lumière, scénographie (via COM&EVENTS) | sur devis |

Les options sont budgétées à 5 % seulement du chiffre d'affaires des packs, avec 40 % de coût direct [H].

**Point technique sur l'enregistrement multipiste.** Le modèle de mélangeur budgété n'enregistre que le programme. L'option suppose un enregistrement **dans chaque caméra** sur SSD USB-C, donc 4 SSD supplémentaires. À financer sur la réserve ou par les premières recettes, et à tester avant toute vente.

**Positionnement prix.** Le Pack 1 est environ 45 % plus cher que le forfait 3 caméras HD à 2 000 DT. Il doit donc se vendre sur la caméra mobile, la redondance et l'archivage 4K. Une version HD allégée à 2 200 DT pourra servir de repli commercial, à équipe réduite.

# 5. Stratégie marketing et commerciale

| Canal | Action | Fréquence | Objectif An 1 [H] |
|:---|:---|:---|---:|
| Réseau existant et COM&EVENTS | Proposer la régie dans chaque devis en cours | Continu | 22 journées |
| Agences et prestataires | Démonstration sur site, tarif partenaire Pack 4 | 2 rendez-vous/semaine | 16 journées |
| Hôtels et centres de congrès | Accord de prestataire recommandé | 10 lieux ciblés | 10 journées |
| Appels d'offres publics, ONU, ONG | Veille TUNEPS et UNGM, dossier type prêt | 2 réponses/mois | 8 journées |
| Site web, démos, réseaux sociaux | Page « Régie 4K », bande-démo, 6 cas clients | 1 contenu/semaine | 4 journées |
| **Total** | | | **60 journées** |

**Règles commerciales**

- **Acompte de 30 % à la commande** pour tout client privé, solde à 30 jours.
- Pas plus de 30 % du chiffre d'affaires avec un même client.
- Remise plafonnée à 10 %, en contrepartie d'un volume d'au moins 5 journées.
- Marchés publics : réponse limitée aux acheteurs dont l'historique de paiement est connu, tant que le fonds de roulement reste sous 50 000 DT.

**Budget marketing An 1 : 5 000 DT HT** — bande-démo et captation test (2 000), site et référencement (1 200), publicité ciblée (1 000), démonstrations clients (800).

**Indicateurs suivis chaque mois :** devis émis, taux de transformation (cible 30 %), journées signées à 60 jours, tarif moyen, délai réel d'encaissement.

# 6. Plan opérationnel, RH et sous-traitance

## 6.1 Équipe type et cachets journaliers [H]

| Poste | Cachet (DT) | Pack 1 | Pack 2 | Pack 3 | Pack 4 |
|:---|---:|---:|---:|---:|---:|
| Réalisateur | 350 | 1 | 1 | 1 | – |
| Ingénieur vision / streaming | 300 | 1 | 1 | 1 | 1 |
| Cadreur caméra fixe | 180 | 2 | 2 | 2 | – |
| Opérateur Ronin | 250 | 1 | 2 | 2 | – |
| Assistant régie / logistique | 120 | – | 1 | – | – |
| **Coût équipe par jour** | | **1 260** | **1 630** | **1 510** | **300** |

## 6.2 Freelances ou équipe permanente
""")
fc=sum(x*12 for x in (2500,2200,1400,1400,1800,1800)); full=R(fc*1.205); frl=sum(a1['crew'].values())
w(T(['Critère','Freelances à la prestation','Équipe permanente de 6'],[['Coût An 1 (DT)',frl,full],['Nature du coût','Variable','Fixe'],['Volume qui rend l\'équipe fixe rentable','–',f'{n(full/1510)} journées complètes/an'],['Risque principal','Disponibilité en été','Charges en basse saison'],['**Choix**','**Retenu**','Écarté']],'lrr'))
w(f"""
Base équipe permanente : 11 100 DT de salaires bruts mensuels cumulés, majorés de 20,5 % de charges patronales et taxes [H].

**Solution retenue :** un technicien polyvalent salarié, responsable du parc (1 500 DT brut/mois, soit 21 690 DT/an chargé), et un vivier de 10 à 12 freelances sous contrat écrit, avec deux titulaires possibles par poste. La nature du contrat (prestation ou CDD) sera validée au regard du droit social.

## 6.3 Déroulement et sauvegarde

| Phase | Contrôle clé |
|:---|:---|
| J−7 | Repérage : débit montant, plan de fréquences, alimentation, plan caméras |
| J−1 | Test complet de la chaîne en atelier, batteries chargées, liste de colisage |
| Jour J | Répétition de bascule, test de diffusion privée, puis direct |
| J+1 | Double sauvegarde, livraison, inventaire et contrôle matériel |

| Point de panne | Solution de secours |
|:---|:---|
| Encodage | Mélangeur en principal, Streaming Encoder 4K en secours, PC OBS en troisième recours |
| Enregistrement | 2 SSD distincts, copie avant démontage |
| Connexion | Fibre du site + agrégation 4G/5G |
| Liaison HF Ronin | Câble SDI pré-tiré, plans sauvés par les 2 caméras fixes |
| Électricité | Onduleur 1500 VA sur la régie |

**Débit montant.** Un direct 4K demande 20 à 51 Mbps stables. Règle interne : disposer de **1,5 fois** le débit visé, sinon diffuser en 1080p et conserver le master 4K. La résolution maximale du flux direct du mélangeur doit être confirmée auprès du fabricant ; l'encodeur 4K dédié couvre ce besoin.

## 6.4 Logistique, assurance, autorisations

- Transport avec le véhicule existant ou loué, inclus dans les coûts directs (80 à 450 DT/jour).
- Assurance tous risques matériel électronique, avec extension transport, vol et lieux tiers : 3 600 DT/an, soit environ 3 % de la valeur HT [H]. Avenant au profit du prêteur.
- **Homologation radio.** Les liaisons Pyro Ultra (2,4/5 GHz), l'intercom et les stabilisateurs sont des équipements radio. Leur importation peut exiger une approbation du CERT et de l'ANF. À traiter **avant** l'expédition.
- Autorisations de tournage et accords de diffusion à la charge contractuelle de l'organisateur.

# 7. Investissement, montage financier et fiscal

## 7.1 Budget détaillé
""")
rows=[]
for (l,it),(nm,h,t) in zip(lots,LS):
    rows.append([f'**{l}**','',''])
    rows+= [[x[0],n(x[1],2),n(x[2],2)] for x in it]
    rows.append(['*Sous-total*',f'*{n(h,2)}*',f'*{n(t,2)}*'])
rows.append(['**TOTAL MATÉRIEL**','**29\u00a0451,62**','**35\u00a0341,93**'])
w(T(['Matériel','€ HT','€ TTC Europe'],rows))
w("\n**Passage en dinars (1 € = 3,3103 DT, majoration import de 45 %)**\n")
w(T(['Lot','€ HT','DT HT livré','DT TTC livré'],[[l[0].split(' — ')[0]+' — '+l[0].split(' — ')[1].split(',')[0],n(l[1],2),h,t] for l,h,t in zip(LS,dh,dt)]+[['**Matériel (base B)**','**29\u00a0451,62**',b(sum(dh)),b(sum(dt))],['Réserve imprévus, accessoires, démarrage','–',B['rht'],B['res']],['**ENVELOPPE PLAFONNÉE**','',b(sum(dh)+B['rht']),'**150\u00a0000**'],['Apport en nature : 2 trépieds + PC OBS','–',0,0]]))
tva=B['vc']+B['vr']
w(f"""
La TVA incluse et récupérable s'élève à **{n(tva)} DT** ({n(B['vc'])} sur le matériel, {n(B['vr'])} sur la réserve). Le coût économique du projet est donc de **{n(150000-tva)} DT HT**. L'apport en nature est repris à 0 DT, sans augmentation de l'enveloppe.

## 7.2 Solidité de la majoration import

| Scénario | Majoration | Total TTC | Écart au plafond |
|:---|---:|---:|---:|
| A — import optimisé | +35 % | 131 617 | {n(150000-131617)} |
| **B — base retenue** | **+45 %** | **141 366** | **8 634** |
| C — surcoût non corrigé | +55 % | 151 115 | {n(150000-151115)} |

**Point critique : les +45 % ne couvrent pas un droit de douane élevé.** Le tableau suivant isole l'effet du droit moyen, avec 8 % de fret, assurance et transit [H] et une TVA de 19 %.
""")
bs=EUR*FX*1.08
rr=[]
for d in (0,.10,.15,.20,.30):
    x=R(bs*(1+d)*1.19); rr.append([f'{int(d*100)} %',x,150000-x,'Tenu' if x<=141366 else ('Tenu en consommant la réserve' if x<=150000 else '**Plafond dépassé**')])
dmax=141366/1.19/bs-1; dm2=150000/1.19/bs-1
w(T(['Droit de douane moyen','Total TTC','Marge sous 150 000','Lecture'],rr,'rrrl'))
w(f"""
Le budget B reste valable jusqu'à un droit moyen d'environ **{pc(dmax,1)}** ; le plafond absolu est atteint à **{pc(dm2,1)}**.

**Ce que prévoit la loi de finances 2026 (loi n° 2025-17 du 12 décembre 2025, art. 75 selon les commentaires consultés) :**

- **Droit de douane à 0 %** sur les matériels destinés aux activités culturelles et audiovisuelles, au profit des entreprises du secteur.
- **TVA à 7 %** sur les équipements de photographie et de production audiovisuelle, au profit des sociétés légalement déclarées.

Certains commentateurs parlent d'entreprises « agréées », d'autres de « légalement déclarées ». Les conditions exactes, la liste des codes SH et le maintien des avantages en 2027 restent à confirmer. **Le plan ne compte sur aucun gain de TVA**, mais il suppose que le droit moyen reste sous {pc(dmax,0)}. Avec une TVA à 7 %, le même matériel reviendrait à {n(R(118795*1.07))} DT TTC, soit {n(141366-R(118795*1.07))} DT de trésorerie en moins à mobiliser.

**Condition suspensive : aucune commande ferme avant l'avis écrit du transitaire, code SH par code SH.** L'origine déclarée des biens (souvent asiatique, même achetés en Europe) peut exclure la préférence tarifaire UE.

## 7.3 Plan B : leviers d'ajustement
""")
s1=1328.33;s2=832.33;s2b=608.17;s3=236
k=FX*1.45
w(T(['Levier','Économie € HT','Économie DT TTC (+45 %)'],[['Pyro S (4K30) au lieu de Pyro Ultra',n(s1),R(s1*k)],['Solidcom C1-6S au lieu du C1 Pro-6S (tarif normal à promo)','608 à 832',f'{n(R(s2b*k))} à {n(R(s2*k))}'],['DeckLink PCIe au lieu de l\'UltraStudio (si PC tour)','236 à 525',f'{n(R(236*k))} à {n(R(525*k))}'],['**Total**',f'**{n(s1+s2b+236)} à {n(s1+s2+525)}**',f'**{n(R(s1*k)+R(s2b*k)+R(236*k))} à {n(R(s1*k)+R(s2*k)+R(525*k))}**']],'lrr'))
c55=R((EUR-s1)*FX*1.55); fxm=150000/(EUR*1.45); fxm2=150000/((EUR-s1-s2b-236)*1.45)
w(f"""
- Avec +55 %, le premier levier suffit : le total passe de 151 115 à **{n(c55)} DT**.
- Sans levier, le plafond tient jusqu'à **1 € = {n(fxm,4)} DT** (+{pc(fxm/FX-1)}). Avec les trois leviers (bas de fourchette), jusqu'à **{n(fxm2,4)} DT** (+{pc(fxm2/FX-1)}).
- Le levier 1 dégrade l'offre : les caméras Ronin passeraient en 4K30, incompatible avec la promesse 4K60 du Pack 2. À n'utiliser qu'en dernier recours.
- Piste supplémentaire : la Micro Studio Camera 4K G2 dispose d'une sortie HDMI. Si un essai confirme le 2160p60 vers le Pyro Ultra, les 2 convertisseurs SDI→HDMI deviennent inutiles (243 € HT).

## 7.4 Comparaison de trois montages

Référence : TMM de 6,99 % (novembre 2026) et taux directeur de 7 %. Les marges bancaires sont des hypothèses à négocier.
""")
la=loan(90000,.11,60,6); lc=loan(105000,.105,60,6); dp,lf,rent,rv=lease(); rent=R(rent)
ia=sum(x[0] for x in la); ic=sum(x[0] for x in lc); lt=dp+48*rent+rv
f=lambda L,y:sum(x[0]+x[1] for x in L[y*12:y*12+12])
w(T(['Critère','1. Banque + autofinancement 40 %','2. Leasing mobilier','3. Mixte PME, autofinancement 30 %'],[
['Montant financé',90000,lf,105000],['Taux [H]','11,0 % (TMM + 4,0)','13,0 % (TMM + 6,0)','10,5 % (TMM + 3,5)'],['Durée','60 mois, franchise 6','48 mois','60 mois, franchise 6'],
['Apport au départ (investissement)',60000,f'{n(150000-141366+dp+R(dp*.19))} TTC',45000],
['Mensualité après franchise',la[6][0]+la[6][1],f'{n(rent)} HT / {n(R(rent*1.19))} TTC',lc[6][0]+lc[6][1]],
['Décaissement An 1 (hors apport)',f(la,0),f'{n(rent*12)} HT',f(lc,0)],['Décaissement An 2',f(la,1),f'{n(rent*12)} HT',f(lc,1)],
['Coût financier total',ia,lt-118795,ic],['TVA sur le matériel','Avancée, puis récupérée','Lissée sur les loyers','Avancée, puis récupérée'],['Garanties','Nantissement, caution','Bailleur propriétaire','Nantissement, SOTUGAR à étudier'],['Délai [H]','4–8 semaines','2–4 semaines','8–12 semaines']],'lrrr'))
w(f"""
Leasing : premier loyer majoré de 20 % ({n(dp)} DT HT), 48 loyers, valeur résiduelle de 1 % ({n(rv)} DT). L'apport affiché inclut la TVA sur le premier loyer et la réserve de 8 634 DT.

**Montage retenu : le schéma 3.** Des deux crédits, c'est celui qui mobilise le moins de fonds propres. Face au leasing, il allège l'An 1 d'environ 10 000 DT de décaissements et laisse la propriété du matériel à la société, pour un coût financier total supérieur d'environ 5 000 DT sur une durée plus longue. **Le schéma 2 est la solution de repli** si la banque tarde : il est plus rapide, mais le bailleur devient l'acquéreur, ce qui peut compliquer l'application de l'avantage douanier réservé aux entreprises du secteur.

**Leviers publics à instruire, non comptés dans les chiffres**

- **Bonification d'intérêts (art. 28 LF 2026)** : prise en charge par l'État de l'écart entre le taux du crédit et le TMM, dans la limite de 3 points, pour les PME de certains secteurs. À 7,5 % au lieu de 10,5 %, l'économie serait de **{n(ic-sum(x[0] for x in loan(105000,.075,60,6)))} DT** sur la durée. Éligibilité du code d'activité à vérifier.
- **BFPME** : établissement public dédié aux PME, qui gère aussi une ligne de crédits d'exploitation (art. 25 LF 2026) utile au fonds de roulement. Le ticket minimum et l'éligibilité du secteur doivent être confirmés ; à défaut, crédit PME auprès d'une banque commerciale aux mêmes paramètres.
- **SOTUGAR** : garantie partielle du crédit.

## 7.5 Amortissement comptable et fiscal

**Retenu : linéaire sur 5 ans (20 %)**, durée d'usage réaliste pour ce matériel. Première dotation à la mise en service.
""")
w(T(['Année','Dotation','Cumul','Valeur nette'],[[f'An {i+1}',a['dep'],sum(x['dep'] for x in A[:i+1]),a['imm']] for i,a in enumerate(A)]))
itv=1790.0; hi=R(118795*itv/EUR)
hi3=R(hi/3); eq15=R((118795-hi)*.15)
w(f"""
**Contrôle fiscal.** Le décret n° 2008-492 plafonne l'amortissement déductible à 33,33 % pour l'informatique et 15 % pour les matériels et équipements industriels. Le classement du matériel audiovisuel n'est pas tranché ici.

| Lecture fiscale | Base HT | Dotation déductible An 1 |
|:---|---:|---:|
| Informatique (encodeur, SSD, UltraStudio) à 33,33 % | {n(hi)} | {n(hi3)} |
| Autres équipements à 15 % | {n(118795-hi)} | {n(eq15)} |
| **Total, lecture restrictive** | **118 795** | **{n(hi3+eq15)}** |
| Dotation du plan (20 %) | 118 795 | 23 759 |

Dans la lecture restrictive, {n(23759-hi3-eq15)} DT seraient réintégrés en An 1, soit environ {n(R((23759-hi3-eq15)*.23))} DT d'impôt supplémentaire, récupérés les années suivantes. L'enjeu est limité. En leasing, la durée minimale d'amortissement citée pour les équipements est de 4 ans, cohérente avec un contrat de 48 mois.

# 8. Prévisionnel financier

## 8.1 Hypothèses d'activité
""")
q=lambda p,i:sum(M1[p][i*3:i*3+3])
w(T(['Journées facturées, An 1','Avr.–juin','Juil.–sept.','Oct.–déc.','Janv.–mars','Total'],[[NM[p]]+[q(p,i) for i in range(4)]+[sum(M1[p])] for p in PK]+[tot('Total',[sum(q(p,i) for p in PK) for i in range(4)]+[60])]))
D=engine.DAYS; td=[sum(d.values()) for d in D]
w(f"""
**Saisonnalité.** Pic corporate et institutionnel d'octobre à décembre, festivals en juillet-août, creux en janvier-février. Le Ramadan est attendu vers fin janvier-fin février 2028 : aucune prestation n'est prévue en février 2028.
""")
w(T(['Journées par an','An 1','An 2','An 3','An 4','An 5'],[[NM[p]]+[d[p] for d in D] for p in PK]+[tot('Total',td),["Taux d'utilisation (base 220 jours)"]+[pc(x/220,0) for x in td]]))
w(f"""
**Autres hypothèses [H] :** tarifs +3 %/an ; cachets, salaires et charges fixes +5,6 %/an, soit le niveau d'inflation d'octobre et novembre 2026. Les tarifs augmentent volontairement **moins vite** que les coûts.

| Délai d'encaissement | Mois de facture | +30 j | +60 j | +90 j |
|:---|---:|---:|---:|---:|
| Pack 1 (corporate) | | 60 % | 40 % | |
| Pack 2 (festivals) | 30 % | | | 70 % |
| Pack 3 (institutionnel) | | | 40 % | 60 % |
| Pack 4 (B2B) | 50 % | 50 % | | |

L'acompte de 30 % des autres clients privés (§ 5) n'est pas compté ici : c'est une marge de prudence.

## 8.2 Compte de résultat prévisionnel (DT HT)
""")
def pl(m):
    X=A[:m]; r=[]
    for p in PK: r.append([NM[p]]+[x['ca'][p] for x in X])
    r.append(['Options']+[x['opt'] for x in X]); r.append(tot("Chiffre d'affaires",[x['CA'] for x in X]))
    r.append(['Cachets des intervenants']+[-sum(x['crew'].values()) for x in X]); r.append(['Transport, data, consommables']+[-sum(x['ext'].values()) for x in X]); r.append(['Coût direct des options']+[-x['optc'] for x in X])
    r.append(tot('Marge sur coûts directs',[x['MB'] for x in X]))
    for kk,l in (('sal','Technicien responsable du parc (chargé)'),('ger','Rémunération du gérant (quote-part)'),('ass','Assurance matériel et RC'),('maint','Maintenance, batteries, pièces'),('net','Internet, SIM, logiciels'),('loc','Local et stockage (quote-part)'),('mkt','Marketing'),('cpt','Comptabilité, juridique, facture électronique'),('div','Déplacements et divers')): r.append([l]+[-x['fix'][kk] for x in X])
    r.append(['TCL (0,2 % du CA TTC)']+[-x['tcl'] for x in X]); r.append(['Démarrage et aléas (réserve consommée)']+[-x['start'] for x in X])
    r.append(tot('EBE',[x['ebe'] for x in X])); r.append(['Dotations aux amortissements']+[-x['dep'] for x in X]); r.append(tot("Résultat d'exploitation",[x['rex'] for x in X]))
    r.append(['Charges financières']+[-x['int'] for x in X]); r.append(['Résultat avant impôt']+[x['rai'] for x in X]); r.append(['Impôt sur les sociétés (20 %)']+[-x['IS'] for x in X]); r.append(['Contribution sociale de solidarité (3 %)']+[-x['css'] for x in X])
    r.append(tot('RÉSULTAT NET',[x['net'] for x in X])); r.append(tot('CAF (résultat net + dotations)',[x['caf'] for x in X])); return r
for x in A:
    assert sum(x['ca'].values())+x['opt']-sum(x['crew'].values())-sum(x['ext'].values())-x['optc']-sum(x['fix'].values())-x['tcl']-x['start']-x['dep']-x['int']-x['IS']-x['css']==x['net']
w(T(['Poste']+Y,pl(3)))
w(f"""
- **Réserve :** traitée comme entièrement dépensée en An 1 ({n(B['rht'])} DT HT). C'est l'hypothèse la plus prudente ; toute économie améliore le résultat.
- **IS :** taux général de 20 % (LF 2025). **CSS :** 3 % retenus par prudence ; des sources annoncent un retour à 1 % en 2027. À actualiser avec la loi de finances 2027, votée mais dont la version définitive reste à vérifier.
- **Gérant :** 1 500 DT/mois imputés au projet, à ajuster selon la rémunération réelle.

**Projection synthétique à 5 ans**
""")
def syn(X): return [['Journées']+[R(sum(x['days'].values())) for x in X],["Chiffre d'affaires"]+[x['CA'] for x in X],['Marge sur coûts directs']+[x['MB'] for x in X],['EBE']+[x['ebe'] for x in X],["Taux d'EBE"]+[pc(x['ebe']/x['CA'],0) for x in X],['Résultat net']+[x['net'] for x in X],['CAF']+[x['caf'] for x in X],['Service de la dette']+[x['int']+x['cap'] for x in X],['DSCR']+[n(x['dscr'],2) for x in X],['Trésorerie finale']+[x['cash'] for x in X]]
w(T(['Indicateur','An 1','An 2','An 3','An 4','An 5'],syn(A)))
w("""
Le DSCR rapporte l'EBE diminué de l'impôt au service de la dette. Celui de l'An 1 bénéficie de la franchise de 6 mois : avec une année pleine de remboursement, il serait de 1,57.

Aucun dividende n'est distribué dans le modèle. Le prêteur peut en faire une condition jusqu'à la fin de l'An 2. Un renouvellement partiel (batteries, SSD, stabilisateurs) est à prévoir vers l'An 5 et sera financé par la trésorerie accumulée.

::: {custom-style="Paysage"}
PAYSAGE_DEBUT
:::

## 8.3 Plan de trésorerie mensuel, An 1 (DT TTC)
""")
mo=B['mon'][:12]; mn=['Avr.','Mai','Juin','Juil.','Août','Sept.','Oct.','Nov.','Déc.','Janv.','Fév.','Mars']
L=[('Encaissements clients nets de retenues','enc',1),('Cachets','crew',-1),('Fournisseurs et charges externes','ext',-1),('Salaire et gérant','sal',-1),('Assurance annuelle','ass',-1),('TVA reversée','tva',-1),('Intérêts','int',-1),('Capital remboursé','cap',-1)]
r=[]; op=CC; ops=[]; var=[]
for m in mo:
    ops.append(op); v=sum(s*m[k_] for _,k_,s in L)-m['isp']; var.append(v); op+=v; assert op==m['cash'],(op,m['cash'])
r.append(['Facturation TTC (info)']+[R(m['ca']*1.19) for m in mo]+[sum(R(m['ca']*1.19) for m in mo)])
r.append(tot('Solde initial',ops+[CC]))
for l,k_,s in L: r.append([l]+[s*m[k_] for m in mo]+[s*sum(m[k_] for m in mo)])
r.append(tot('Variation',var+[sum(var)])); r.append(tot('Solde final',[m['cash'] for m in mo]+[mo[-1]['cash']]))
w(T(['Poste']+mn+['Total'],r))
tm=B['trough']; dl=one[5][1]['trough']
w(f"""
Avant le mois 1, l'enveloppe de 150 000 DT est entièrement dépensée ; le solde initial de 25 000 DT provient du compte courant du porteur. Aucun impôt sur les bénéfices n'est décaissé en An 1.

::: {{custom-style="Paysage"}}
PAYSAGE_FIN
:::

**Lecture**

- **Point bas : {n(tm[0])} DT en {['','avril','mai','juin'][tm[1]]}**, malgré les 25 000 DT d'apport en fonds de roulement. Sans cet apport, le projet serait en découvert dès le premier mois. C'est pourquoi il est demandé en plus de l'enveloppe.
- **Retard généralisé de 60 jours :** le point bas descend à **{n(dl[0])} DT** en novembre. La facilité de caisse de 30 000 DT couvre ce cas.
- **TVA :** le crédit de {n(tva)} DT né de l'investissement évite tout reversement pendant les premiers mois. Il s'impute sur la TVA collectée, il n'est pas remboursé en espèces.
- **Retenues à la source :** 3 % sur les encaissements, imputables sur l'IS, et 25 % de la TVA retenue par les clients publics (appliquée au Pack 3) [H].

## 8.4 Bilan prévisionnel simplifié (DT)
""")
M0=dict(imm=118795,ar=0,tvac=tva,pre=B['rht'],wht=0,cash=CC,eq=45000,ret=0,cc=CC,debt=105000,ap=0,vd=0,isd=0)
bl=[M0]+[dict(imm=x['imm'],ar=x['ar'],tvac=x['vat'],pre=0,wht=x['wht'],cash=x['cash'],eq=45000,ret=x['ret'],cc=CC,debt=x['debt'],ap=x['ap'],vd=x['vdue'],isd=x['isdue']) for x in A[:3]]
ak=('imm','ar','tvac','pre','wht','cash');pk=('eq','ret','cc','debt','ap','vd','isd')
for z in bl: assert sum(z[i] for i in ak)==sum(z[i] for i in pk),z
G=lambda kk:[z[kk] for z in bl]
w(T(['Poste','Démarrage','Fin An 1','Fin An 2','Fin An 3'],[['Immobilisations nettes']+G('imm'),['Créances clients TTC']+G('ar'),['Crédit de TVA']+G('tvac'),["Charges constatées d'avance (réserve)"]+G('pre'),['Retenues à la source à imputer']+G('wht'),['Trésorerie']+G('cash'),tot('TOTAL ACTIF',[sum(z[i] for i in ak) for z in bl]),
['Apport du porteur']+G('eq'),['Résultats cumulés']+G('ret'),['Compte courant bloqué']+G('cc'),['Emprunt à moyen terme']+G('debt'),['Fournisseurs et TCL']+G('ap'),['TVA à payer']+G('vd'),['Impôts à payer']+G('isd'),tot('TOTAL PASSIF',[sum(z[i] for i in pk) for z in bl])]))
w("\n## 8.5 Plan de financement\n\n**Plan initial (DT TTC)**\n")
w(T(['Emplois','Montant','Ressources','Montant'],[['Matériel livré et dédouané',141366,'Crédit moyen terme (70 %)',105000],['Réserve imprévus et démarrage',8634,'Apport du porteur (30 %)',45000],['**Enveloppe plafonnée**','**150\u00a0000**','**Total enveloppe**','**150\u00a0000**'],['Fonds de roulement (hors enveloppe)',25000,'Compte courant bloqué',25000],['**TOTAL**','**175\u00a0000**','**TOTAL**','**175\u00a0000**']],'lrlr'))
bf=[z['ar']+z['tvac']+z['pre']+z['wht']-z['ap']-z['vd']-z['isd'] for z in bl]
w("\n**Plan triennal (DT)**\n")
em=[]; 
caf=[x['caf'] for x in A[:3]]; cap=[x['cap'] for x in A[:3]]; dbf=[bf[i+1]-bf[i] for i in range(3)]; dc=[c-k_-d for c,k_,d in zip(caf,cap,dbf)]
assert [CC+sum(dc[:i+1]) for i in range(3)]==[x['cash'] for x in A[:3]]
w(T(['Poste','Démarrage']+Y,[['Apport et compte courant',70000,0,0,0],['Crédit moyen terme',105000,0,0,0],['CAF',0]+caf,tot('Total ressources',[175000]+caf),['Investissement HT',118795,0,0,0],['Variation du BFR (dont TVA et réserve)',bf[0]]+dbf,['Remboursement du capital',0]+cap,tot('Total emplois',[118795+bf[0]]+[x+y for x,y in zip(dbf,cap)]),tot('Variation de trésorerie',[CC]+dc),['Trésorerie cumulée',CC]+[x['cash'] for x in A[:3]]]))
w("""
Une variation négative du BFR libère de la trésorerie : en An 1, la récupération de la TVA compense la hausse des créances.

## 8.6 Rentabilité et seuil

""")
w(T(['Seuil de rentabilité']+Y,[['Charges fixes totales (avec dotations et intérêts)']+g('fc'),['Taux de marge sur coûts directs']+[pc(x['MB']/x['CA']) for x in A[:3]],tot('Point mort en CA',[R(x['be']) for x in A[:3]]),['**Point mort en journées**']+[f"**{n(x['bed'],1)}**" for x in A[:3]],['Journées prévues']+td[:3],['Marge de sécurité']+[pc(1-x['be']/x['CA']) for x in A[:3]]]))
w("\n**Flux du projet avant financement (DT HT)**\n")
F=B['f'];de=B['det']
w(T(['Flux','Départ','An 1','An 2','An 3','An 4','An 5'],[['Investissement et réserve',F[0],0,0,0,0,0],['EBE hors réserve',0]+[x[0] for x in de],['Impôt théorique (23 %)',0]+[-x[1] for x in de],["Variation du BFR d'exploitation",0]+[-x[2] for x in de],['Valeur résiduelle nette et reprise du BFR',0]+[x[3] for x in de],tot('Flux net',F),['Flux cumulé']+[sum(F[:i+1]) for i in range(6)]]))
w(f"""
| Indicateur | Résultat |
|:---|---:|
| VAN à 14 % | **{n(B['npv'])} DT** |
| TRI | **{pc(B['irr'])}** |
| Délai de récupération | **{n(B['pb'],1)} ans** |

Taux d'actualisation de 14 % [H], soit le TMM plus environ 7 points de prime de risque. Valeur résiduelle : 10 % du prix HT, nette d'impôt [H]. Le TRI paraît élevé parce que l'outil est léger et s'appuie sur une structure existante. Il dépend surtout du nombre de journées vendues, pas du prix du matériel.

# 9. Analyse de sensibilité

## 9.1 Trois scénarios
""")
S=[P,B,Q]
w(T(['Paramètre','Prudent','Réaliste','Optimiste'],[['Journées vendues','−25 %','Base','+15 %'],['Tarif moyen','−10 %','Base','+5 %'],['EUR/TND',f'{n(FX*1.05,4)} (+5 %)','3,3103',f'{n(FX*.97,4)} (−3 %)'],['Matériel livré TTC']+[x['ttc'] for x in S],['Réserve restante TTC']+[x['res'] for x in S],['Journées An 1 / An 2 / An 3']+[' / '.join(n(sum(y['days'].values()),0) for y in x['ann'][:3]) for x in S]]+
[[f'{l} {yy}']+[x['ann'][i][kk] for x in S] for kk,l in (('CA','CA'),('ebe','EBE'),('net','Résultat net')) for i,yy in enumerate(Y)]+[[f'DSCR {yy}']+[n(x['ann'][i]['dscr'],2) for x in S] for i,yy in enumerate(Y)]+[['Trésorerie fin '+yy]+[x['ann'][i]['cash'] for x in S] for i,yy in enumerate(Y)]+[['VAN à 14 %']+[R(x['npv']) for x in S],['TRI']+[pc(x['irr']) for x in S],['Délai de récupération (ans)']+[n(x['pb'],1) for x in S]]))
pm=PM['ann']
w(f"""
Journées arrondies à l'unité. L'enveloppe reste plafonnée à 150 000 DT dans les trois cas : seule la réserve absorbe le change.

**Le scénario prudent, sans réaction, ne rembourse pas la dette par sa seule exploitation.** Il combine trois chocs défavorables pendant cinq ans. Le plan de réaction se déclenche si moins de **10 journées** ont été facturées à la fin du premier trimestre d'exploitation (12 prévues) :

- rémunération du gérant imputée au projet réduite de moitié (−9 000 DT/an) ;
- marketing ramené à 3 000 DT/an ;
- le gérant réalise lui-même environ une prestation sur deux et l'équipe est resserrée (cachets −15 %).
""")
w(T(['Prudent']+Y,[['EBE sans mesures']+[x['ebe'] for x in P['ann'][:3]],['EBE avec mesures']+[x['ebe'] for x in pm[:3]],['DSCR sans mesures']+[n(x['dscr'],2) for x in P['ann'][:3]],['**DSCR avec mesures**']+[f"**{n(x['dscr'],2)}**" for x in pm[:3]],['Trésorerie finale avec mesures']+[x['cash'] for x in pm[:3]]]))
w(f"""
Avec ces mesures, le point bas de trésorerie est de {n(PM['trough'][0])} DT. L'An 1 reste {'couvert' if pm[0]['dscr']>=1 else 'insuffisant à lui seul et repose sur le fonds de roulement apporté'}. En complément, un rééchelonnement ou la cession d'une partie du matériel resterait à négocier.

## 9.2 Effet de chaque risque pris isolément
""")
w(T(['Choc','EBE An 1','DSCR An 1','DSCR An 2','Point bas de trésorerie','VAN à 14 %','TRI'],[[l,x['ann'][0]['ebe'],n(x['ann'][0]['dscr'],2),n(x['ann'][1]['dscr'],2),x['trough'][0],R(x['npv']),pc(x['irr'])] for l,x in one]))
lo,hi_=.4,1
for _ in range(30):
    m=(lo+hi_)/2
    if run(vol=m)['ann'][1]['dscr']>1: hi_=m
    else: lo=m
w(f"""
- **Les journées et les tarifs sont les variables décisives.** La dette de l'An 2 reste couverte jusqu'à une baisse de {pc(1-hi_,0)} des journées, soit environ {n(72*hi_,0)} journées au lieu de 72.
- **Le change pèse peu sur la rentabilité**, mais il consomme la réserve. La légère hausse d'EBE affichée est comptable : la réserve passe en matériel amorti au lieu de charges.
- **Le retard de paiement est un risque de liquidité, pas de rentabilité.** Il justifie la facilité de caisse.

# 10. Matrice des risques

Probabilité (P) et impact (I) notés de 1 à 5 ; criticité = P × I. Notation du porteur, à discuter.

| Risque | P | I | P × I | Prévention | Plan de secours |
|:---|---:|---:|---:|:---|:---|
| Retards de paiement publics et corporate | 4 | 4 | 16 | Acomptes, sélection des acheteurs, relance à J+1, plafond d'encours | Facilité de caisse 30 000 DT, affacturage |
| Volume inférieur au plan | 3 | 5 | 15 | Lettres d'intention avant signature, Pack 4 | Plan de réaction du § 9.1 |
| Droits de douane ou refus d'exonération | 3 | 4 | 12 | Avis écrit du transitaire avant commande | Leviers du plan B, achat local, leasing |
| Blocage d'homologation radio | 3 | 4 | 12 | Dossier CERT/ANF avant expédition | Exploitation filaire des 2 Ronin |
| Perte du signal HF en salle dense | 3 | 4 | 12 | Repérage, plan de fréquences, récepteurs proches de la scène | Câble SDI pré-tiré, 2 caméras fixes |
| Concurrence à bas prix | 4 | 3 | 12 | Vente sur la redondance et la mobilité | Version HD allégée |
| Panne en direct | 2 | 5 | 10 | Test complet à J−1, double encodage | PC OBS, matériel loué chez un confrère |
| Hausse EUR/TND | 3 | 3 | 9 | Devis fermes, règlement rapide, réserve | Leviers du plan B |
| Vol, casse | 2 | 4 | 8 | Assurance tous risques, inventaire, numéros de série | Indemnisation, location temporaire |
| Indisponibilité du gérant ou d'un technicien clé | 2 | 4 | 8 | Deux titulaires par poste, procédures écrites | Réalisateur freelance référent |
| Obsolescence | 2 | 2 | 4 | Amortissement sur 5 ans | Revente et renouvellement partiel |

# 11. Feuille de route sur 90 jours

Départ proposé : **4 janvier 2027 (J1)**. Le Ramadan, attendu vers le 8 février–9 mars 2027, ralentira banque, douane et transport ; le calendrier en tient compte.

| Période | Actions | Livrable de validation |
|:---|:---|:---|
| J1–J10 | Devis fermes, codes SH, consultation du transitaire et de l'expert-comptable, port Thunderbolt du PC | Avis écrit douane et TVA |
| J1–J15 | Dossier déposé à 2 banques et 1 société de leasing | Accusés de dépôt |
| J5–J30 | Prospection et lettres d'intention ; dossier CERT/ANF ; adhésion facture électronique TTN | 12 journées pré-réservées |
| J30–J40 | Accord de crédit, garanties, versement de l'apport | Contrat signé |
| **J40** | **Décision GO / NO GO** | Coût livré ≤ 150 000 DT confirmé |
| J41–J45 | Commande groupée, assurance transport | Bons de commande |
| J45–J70 | Expédition, dédouanement, livraison | Déclaration en douane, inventaire |
| J70–J78 | Intégration en flight case, câblage, mise à jour des logiciels | Régie opérationnelle |
| J78–J85 | Formation, 2 répétitions générales, bande-démo | Test de 4 h sans coupure |
| J85–J90 | Assurance active, premier événement | **Première facture électronique** |

**Conditions du GO à J40 :** (1) coût livré confirmé sous le plafond ; (2) financement signé ; (3) au moins 12 journées en lettres d'intention ; (4) pas d'obstacle à l'homologation radio. Si une condition manque, la commande est reportée. Le chemin critique est l'accord bancaire : un dossier BFPME plus long décalerait le démarrage, d'où la consultation du leasing en parallèle.

**Facturation électronique.** Depuis le 1er janvier 2026, l'obligation s'étend aux prestations de services (art. 53 LF 2026). La note commune n° 02/2026 évoque une application progressive : l'adhésion à El Fatoora doit être engagée sans attendre.

# Conclusion et demande

TOPPIX PRODUCTION sollicite :

1. un **crédit à moyen terme de 105 000 DT** sur 60 mois, avec 6 mois de franchise en capital ;
2. une **facilité de caisse de 30 000 DT**, renouvelable annuellement.

**Garanties proposées, à négocier :** nantissement du matériel, délégation de l'assurance, blocage du compte courant de 25 000 DT, caution du gérant, garantie SOTUGAR si accessible.

**Engagements proposés :** reporting trimestriel (journées, encours clients, trésorerie), pas de dividende avant la fin de l'An 2, DSCR cible d'au moins 1,20.

# Annexe A — Hypothèses à valider

| Hypothèse | Valeur retenue | À valider par |
|:---|:---|:---|
| Journées vendues An 1 à An 3 | 60 / 72 / 82 | Carnet de commandes, historique |
| Tarifs des packs | 2 900 / 5 500 / 4 800 / 1 900 DT HT | Devis et ventes passées |
| Cachets journaliers | 120 à 350 DT | Freelances consultés |
| Salaire du technicien | 1 500 DT brut, +20,5 % | Expert-comptable (CNSS, TFP, FOPROLOS, accident) |
| Crédit | 10,5 %, TMM + 3,5 | Banque |
| Leasing | 13 %, 48 mois, 20 % d'apport | Société de leasing |
| Majoration import | +45 % TVA incluse | Transitaire |
| Droits de douane et TVA réduite | Droit moyen sous 13 %, TVA 19 % | Transitaire, douane |
| IS / CSS | 20 % / 3 % | Expert-comptable, LF 2027 |
| Amortissement | 5 ans linéaire | Expert-comptable |
| Retenue à la source | 3 % des encaissements | Expert-comptable (taux selon la nature de la prestation) |
| Délais clients | 0 à 90 jours | Balance âgée |
| Assurance | 3 600 DT/an | Courtier |
| Taux d'actualisation | 14 % | Banque, conseil |

Le modèle ne compte pas les intérêts intercalaires avant avril 2027 ni les frais de dossier et de garantie, à demander à la banque.

# Annexe B — Sources externes consultées (décembre 2026)

Informations relevées par recherche web, sans lecture intégrale des textes officiels. Les points fiscaux et douaniers doivent être vérifiés au JORT.

- Loi de finances 2026, loi n° 2025-17 : [jort.tn](https://jort.tn/view/journal-officiel/fr/2025/148/loi-2025-17/), [lois.tn](https://lois.tn/doc/108942), [MGI BFC](https://www.bfc.com.tn/Loi-de-Finances-2026-MGI-BFC.pdf)
- TMM et taux directeur : [La Presse](https://www.lapresse.tn/2026/12/13/bct-les-reserves-en-devises-couvrent-87-jours-dimportation/), [WMC](https://www.webmanagercenter.com/2026/10/01/573743/tmm-en-tunisie-apres-le-pic-de-2023-le-taux-se-stabilise-a-7/), [BCT](https://www.bct.gov.tn/bct/siteprod/index.jsp?la=AN)
- Inflation de novembre 2026 : [Business News](https://businessnews.com.tn/2026/12/05/inflation-le-taux-atteint-56-en-novembre-2026/1432340/)
- IS et CSS : [PwC](https://taxsummaries.pwc.com/tunisia/corporate/taxes-on-corporate-income), [Luca Pacioli](https://lucapacioli.com.tn/blog/tunisia-corporate-income-tax-2026)
- Amortissements : [décret n° 2008-492](https://www.jurisitetunisie.com/tunisie/codes/cirppis/08-0492.htm), [PwC](https://taxsummaries.pwc.com/tunisia/corporate/deductions)
- Bonification d'intérêts PME : [Finco](https://finco.tn/blog/prise-en-charge-interets-bancaires-pme-tunisie-2026) ; BFPME : [Managers](https://managers.tn/2026/03/31/financement-des-pme-larticle-85-de-la-loi-de-finances-active/)
- Facturation électronique : [IA-Consult](https://ia-consult.tn/blog/facturation-electronique-2026-tunisie/) ; retenues à la source : [Finco](https://finco.tn/blog/retenue-a-la-source-tunisie-2026)
- Tarifs concurrents : [L'boita36](https://lboita36.tn/en/live-streaming/), [Delphiprod](https://delphiprod.com/couverture-evenementielle-tunisie/), [5sens](https://5sens.tn/en/prix-video-entreprise-tunisie-2026/)
- Retards de paiement : [Business News](https://businessnews.com.tn/2026/06/30/retards-de-paiement-la-ftapme-presse-letat-de-regler-les-creances-des-pme/1408243/) ; tourisme d'affaires : [allAfrica](https://fr.allafrica.com/stories/202509290353.html) ; festivals : [agenda culturel](https://djerba.holiday/en/agenda-culturel)
- Homologation radio : [présentation CERT](https://www.itu.int/en/ITU-D/Technology/Documents/Events2014/CI_Workshop_Maghreb_Tunis_December14/Presentations/CI_Maghreb_Workshop_Tunis_Dec14%20_%20S6_2_CERT.pdf) (2014, procédure à actualiser)
- Prix du matériel et cours EUR/TND du 24 décembre 2026 : données fournies par le porteur.

# Annexe C — Pièces à joindre avant dépôt

- États financiers des 3 derniers exercices, déclarations fiscales, attestation CNSS.
- Extrait du RNE, statuts, matricule fiscal, CIN du gérant.
- Relevés bancaires sur 12 mois et état des engagements en cours.
- Devis fournisseurs datés et avis écrit du transitaire.
- Factures de sous-traitance régie 2024-2026, qui prouvent l'économie attendue.
- Lettres d'intention clients et principales références.
- CV du gérant et des techniciens référents.
- Justificatif de l'apport de 70 000 DT.
""")
md='\n'.join(O)
open('raw.md','w').write(md)
clean=md
for tag in ('PAYSAGE_DEBUT','PAYSAGE_FIN'): clean=clean.replace('::: {custom-style="Paysage"}\n'+tag+'\n:::\n\n','')
open('Plan_affaires_TOPPIX_regie_4K.md','w').write(clean)

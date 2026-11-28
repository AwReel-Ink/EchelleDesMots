#!/usr/bin/env python3
"""Construit js/words.js à partir du dossier dico/ (voir dico/CAHIER_DES_CHARGES.md).

Usage (depuis la racine du dépôt) :   python3 outils/construire-dico.py
"""
import re, sys, unicodedata, pathlib, datetime

RACINE = pathlib.Path(__file__).resolve().parent.parent
DICO = RACINE / 'dico'
LONGUEURS = range(3, 8)

def norm(mot):
    """Minuscules, sans accent, œ→oe, æ→ae. Renvoie '' si le mot contient autre chose que a-z."""
    m = mot.strip().lower().replace('œ', 'oe').replace('æ', 'ae')
    m = ''.join(c for c in unicodedata.normalize('NFD', m) if unicodedata.category(c) != 'Mn')
    return m if re.fullmatch('[a-z]+', m) else ''

def lire(chemin):
    """Mots d'un fichier texte : une ligne = un mot ; # = commentaire ; les lignes « Mots de N lettres : » sont ignorées."""
    mots = []
    for ligne in chemin.read_text(encoding='utf-8').splitlines():
        ligne = ligne.split('#', 1)[0].strip()
        if not ligne or ligne.endswith(':'):
            continue
        mots.append(ligne)
    return mots

def main():
    par_long = {n: set() for n in LONGUEURS}
    origine, rejets = {}, []
    fichiers = sorted((DICO / 'sources').glob('*.txt')) + sorted((DICO / 'ajouts').glob('*.txt'))
    for f in fichiers:
        for brut in lire(f):
            m = norm(brut)
            if not m or len(m) not in par_long:
                rejets.append(brut); continue
            par_long[len(m)].add(m); origine.setdefault(m, f.name)
    exclus = {norm(m) for m in lire(DICO / 'exclus.txt')} - {''}
    for n in par_long: par_long[n] -= exclus

    courants, hors_dico = {}, []
    for n in LONGUEURS:
        f = DICO / 'courants' / f'courants-{n}.txt'
        liste = {norm(m) for m in lire(f)} - {''} if f.exists() else set()
        ok = {m for m in liste if len(m) == n and m in par_long[n]}
        hors_dico += sorted(liste - ok)
        courants[n] = sorted(ok)

    js = ['// Fichier généré par outils/construire-dico.py — ne pas modifier à la main.',
          '// Pour ajouter des mots : voir dico/CAHIER_DES_CHARGES.md',
          'export const MOTS = {']
    js += [f'  {n}: "{" ".join(sorted(par_long[n]))}",' for n in LONGUEURS] + ['};', 'export const COURANTS = {']
    js += [f'  {n}: "{" ".join(courants[n])}",' for n in LONGUEURS] + ['};', '']
    (RACINE / 'js' / 'words.js').write_text('\n'.join(js), encoding='utf-8')

    # Statistiques dans le cahier des charges (entre les balises STATS)
    lignes = ['| Longueur | Mots acceptés | Mots courants (réponses, cibles) |', '|---|---:|---:|']
    lignes += [f'| {n} lettres | {len(par_long[n])} | {len(courants[n])} |' for n in LONGUEURS]
    lignes += [f'| **Total** | **{sum(len(v) for v in par_long.values())}** | **{sum(len(v) for v in courants.values())}** |', '',
               f'Dernière construction : {datetime.date.today().isoformat()} · {len(exclus)} mot(s) exclu(s) · {len(rejets)} ligne(s) ignorée(s) (tirets, apostrophes, longueur hors 3-7).']
    cahier = DICO / 'CAHIER_DES_CHARGES.md'
    if cahier.exists():
        t = cahier.read_text(encoding='utf-8')
        t = re.sub(r'(<!-- STATS -->).*?(<!-- /STATS -->)', lambda m: m.group(1) + '\n' + '\n'.join(lignes) + '\n' + m.group(2), t, flags=re.S)
        cahier.write_text(t, encoding='utf-8')
    print('\n'.join(lignes))
    if hors_dico:
        print(f'\nAttention : {len(hors_dico)} mot(s) courant(s) absent(s) du dictionnaire, ignorés :', ' '.join(hors_dico[:50]))
    return 0

if __name__ == '__main__':
    sys.exit(main())

"""Read-only FBCV adapter. URLs discovered in the official site's public JS."""
import base64
import json
import re
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse, parse_qs

SEASON = '2026'
HEADERS = {'User-Agent': 'NBF-personal-results/1.0', 'Referer': 'https://www.fbcv.es/', 'Origin': 'https://www.fbcv.es'}

def request(url, encoded=False):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=25) as r:
                raw = r.read()
            if encoded:
                raw = base64.b64decode(raw)
            obj = json.loads(raw)
            if isinstance(obj, dict) and 'result' in obj:
                if obj['result'] != 'OK':
                    raise ValueError(obj.get('message', 'Error FBCV'))
                return obj['messageData']
            return obj
        except Exception:
            if attempt == 2:
                raise
            time.sleep(attempt + 1)

class FBCV:
    def __init__(self, competition_url):
        with urllib.request.urlopen(urllib.request.Request(competition_url, headers=HEADERS), timeout=25) as r:
            html = r.read().decode('utf-8')
        match = re.search(r'var owbasket = (\{.*?\});', html)
        if not match:
            raise ValueError('La configuración pública de FBCV ha cambiado')
        config = json.loads(match[1])['owbasket-apis'][0]
        self.base = config['esb']['url']
        self.stats_base = config['msstats']['url']
        self.streaming_base = config.get('streaming', {}).get('url')
        if urlparse(self.base).hostname != 'esb.optimalwayconsulting.com' or urlparse(self.stats_base).hostname != 'msstats.optimalwayconsulting.com':
            raise ValueError('El proveedor oficial ha cambiado; revisar antes de descargar')
        seasons = self.get('Season/getActiveWebVisibility')
        season = next((s for s in seasons if str(s['idSeason']) == SEASON), None)
        if not season or '2026-2027' not in season['name']:
            raise ValueError('No se ha confirmado la temporada 2026/27')
        self.current = any(str(s['idSeason']) == SEASON and str(s['active']) == '1' for s in seasons)

    def get(self, path):
        return request(f'{self.base}/{path}', encoded=True)

    def live_scores(self):
        if not self.streaming_base or urlparse(self.streaming_base).scheme != 'https' or urlparse(self.streaming_base).netloc != 'streaming.optimalwayconsulting.com':
            raise ValueError('Proveedor de marcadores en juego desconocido')
        scores = request(f'{self.streaming_base}/fbcv/streaming/results')
        if not isinstance(scores, dict):
            raise ValueError('Formato de marcadores en juego no reconocido')
        return scores

    def group(self, url):
        gid = parse_qs(urlparse(url).query)['id'][0]
        if not gid.isdigit():
            raise ValueError('Identificador de grupo inválido')
        obj = self.get(f'FCBQWeb/getAllGamesByGrupWithMatchRecords/{gid}')
        if str(obj['group']['season']) != SEASON:
            raise ValueError(f'El grupo {gid} no pertenece a 2026/27')
        return obj

    def stats(self, match):
        uid = match.get('universallyid')
        if not uid:
            return None
        if not re.fullmatch(r'[a-zA-Z0-9-]+', uid):
            raise ValueError('Identificador de estadísticas inválido')
        obj = request(f'{self.stats_base}/fbcv/getJsonWithMatchStats/{uid}?currentSeason={str(self.current).lower()}')
        if not obj:
            return None
        if not isinstance(obj.get('teams'), list) or len(obj['teams']) != 2:
            raise ValueError('Formato de estadísticas no reconocido')
        if not match.get('resultsVisibles') or str(match.get('dmrVisiblePublicPlayerStats')) != '1' or str(match.get('competitionStatsVisibility')) != '1':
            return None
        expected = {str(match['idLocalTeam']), str(match['idVisitorTeam'])}
        if {str(t['teamIdExtern']) for t in obj['teams']} != expected:
            raise ValueError('Las estadísticas no corresponden a los equipos del partido')
        return obj

def read_config(path):
    rows = []
    for number, line in enumerate(path.read_text().splitlines(), 1):
        if not line.strip() or line.lstrip().startswith('#'):
            continue
        parts = [p.strip() for p in line.split(',')]
        if len(parts) != 3:
            raise ValueError(f'competiciones.txt, línea {number}: se esperan competición, equipo, URL')
        category, name, url = parts
        u = urlparse(url)
        if u.scheme != 'https' or u.hostname != 'www.fbcv.es' or u.path.rstrip('/') != '/competiciones/competicion':
            raise ValueError(f'URL de competición no válida en línea {number}')
        rows.append({'category': category, 'name': name, 'url': url})
    if not rows:
        raise ValueError('competiciones.txt está vacío')
    return rows

def group_matches(group):
    matches = {}
    for round_ in group.get('rounds', {}).values():
        for match in round_.get('matches', {}).values():
            if str(match['season']) != SEASON:
                raise ValueError('Partido de otra temporada')
            matches[str(match['idMatch'])] = match
    return list(matches.values())

def resolve_team(matches, name):
    found = {}
    for m in matches:
        for side in ('Local', 'Visitor'):
            if m[f'name{side}Team'].strip().casefold() == name.strip().casefold():
                found[str(m[f'id{side}Team'])] = m[f'name{side}Team'].strip()
    if len(found) != 1:
        raise ValueError(f'{name}: {len(found)} coincidencias exactas; revisar competiciones.txt')
    return next(iter(found))

def parallel(func, items):
    with ThreadPoolExecutor(max_workers=3) as pool:
        yield from pool.map(func, items)

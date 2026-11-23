"""Deterministic normalization and aggregates from per-match records."""
from datetime import date, timedelta

METRICS = ('minutes', 'points', 'twoMade', 'twoAttempted', 'threeMade', 'threeAttempted', 'ftMade', 'ftAttempted', 'fouls')

def number(value):
    if value is None or value == '':
        return None
    try:
        result = float(value)
        return result if result >= 0 else None
    except (TypeError, ValueError):
        return None

def monday(day):
    d = date.fromisoformat(day)
    return (d - timedelta(days=d.weekday())).isoformat()

def in_progress(m):
    return (str(m.get('state')) == '0' and bool(m.get('matchStartedHour'))
            and bool(m.get('adGameId')) and not m.get('universallyid')
            and str(m.get('permissions', {}).get('public', {}).get('dmrVisibleStream')) == '1')

def normalize_match(m):
    state = str(m.get('state'))
    visible = m.get('resultsVisibles') is True or str(m.get('resultsVisibles')) == '1'
    local = number(m.get('localScore')) if visible else None
    visitor = number(m.get('visitorScore')) if visible else None
    finished = state == '1' and local is not None and visitor is not None
    live = in_progress(m)
    score = m.get('liveScore') or {}
    status = 'Finalizado' if finished else 'En juego' if live else {'3': 'Suspendido', '4': 'Aplazado'}.get(state, 'Pendiente')
    return {
        'id': str(m['idMatch']), 'homeId': str(m['idLocalTeam']), 'awayId': str(m['idVisitorTeam']),
        'home': m['nameLocalTeam'].strip(), 'away': m['nameVisitorTeam'].strip(),
        'date': m.get('matchDay'), 'status': status,
        'venue': (m.get('nameField') or '').strip(),
        'town': (m.get('nameTown') or '').strip(),
        'homeScore': local if finished else number(score.get('scoreLocal')) if live and visible else None,
        'awayScore': visitor if finished else number(score.get('scoreVisitor')) if live and visible else None,
        'dateBasis': 'Fecha vigente publicada por FBCV',
        'url': f"https://www.fbcv.es/competiciones/partido?id={m['idMatch']}&tab={2 if live else 1}",
        'statsMode': m.get('statsVisualizationMode') or 'BAS',
    }

def normalize_players(stats, match, team_id):
    team = next(t for t in stats['teams'] if str(t['teamIdExtern']) == team_id)
    result = []
    for index, p in enumerate(team.get('players', [])):
        data = p.get('data') or {}
        minutes = number(p.get('timePlayed'))
        # Presence on a roster is never evidence of participation.
        explicit = p.get('gamePlayed')
        played = explicit in (1, '1', True) or p.get('starting') is True or (minutes is not None and minutes > 0) or any(e.get('type') == 'IN_TYPE' for e in p.get('inOutsList', []))
        if not played and explicit not in (0, '0', False):
            played = any((number(data.get(k)) or 0) > 0 for k in ('score', 'faults', 'shotsOfOneAttempted', 'shotsOfTwoAttempted', 'shotsOfThreeAttempted'))
        identity = p.get('uuid')
        if not identity:
            # No cross-match merge without an official UUID; actorId may be match-specific.
            identity = f"match:{match['id']}:{p.get('actorId', index)}"
        values = {
            'minutes': minutes, 'points': number(data.get('score')), 'fouls': number(data.get('faults')),
            'twoMade': number(data.get('shotsOfTwoSuccessful')), 'twoAttempted': number(data.get('shotsOfTwoAttempted')),
            'threeMade': number(data.get('shotsOfThreeSuccessful')), 'threeAttempted': number(data.get('shotsOfThreeAttempted')),
            'ftMade': number(data.get('shotsOfOneSuccessful')), 'ftAttempted': number(data.get('shotsOfOneAttempted')),
        }
        # Preserve published attempts in every category, including categories
        # recording only made baskets. Never infer missing data from stats mode.
        for made, attempted in [('twoMade', 'twoAttempted'), ('threeMade', 'threeAttempted'), ('ftMade', 'ftAttempted')]:
            if values[made] is None or values[attempted] is None:
                values[made] = values[attempted] = None
        result.append({'id': str(identity), 'name': p['name'].strip(), 'played': played, 'metrics': values})
    return result

def aggregate(teams, matches, player_records):
    rows = []
    coverage = {}
    for team in teams:
        tid = team['id']
        finished = [m for m in matches if m['status'] == 'Finalizado' and tid in (m['homeId'], m['awayId'])]
        available = [m for m in finished if f"{m['id']}:{tid}" in player_records]
        coverage[tid] = {'available': len(available), 'finished': len(finished)}
        people = {}
        for m in available:
            for p in player_records[f"{m['id']}:{tid}"]:
                row = people.setdefault(p['id'], {'id': p['id'], 'teamId': tid, 'name': p['name'], 'games': 0, 'totals': {k: None for k in METRICS}, 'counts': {k: 0 for k in METRICS}})
                row['name'] = p['name']
                if not p['played']:
                    continue
                row['games'] += 1
                for key, value in p['metrics'].items():
                    if value is not None:
                        row['totals'][key] = (row['totals'][key] or 0) + value
                        row['counts'][key] += 1
        for row in people.values():
            row['averages'] = {k: row['totals'][k] / row['counts'][k] if row['counts'][k] else None for k in METRICS}
            rows.append(row)
    return rows, coverage

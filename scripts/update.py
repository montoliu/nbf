#!/usr/bin/env python3
"""Descarga los datos FBCV y genera site/data.json (lo ejecuta GitHub Actions)."""
import argparse
import json
import os
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
from fbcv import FBCV, read_config, group_matches, resolve_team, parallel
from model import normalize_match, normalize_players, aggregate, in_progress

ROOT = Path(__file__).resolve().parents[1]

def atomic_json(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix('.tmp')
    temp.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + '\n')
    os.replace(temp, path)

def main():
    parser = argparse.ArgumentParser(description='Actualizar manualmente los datos FBCV de 2026/27')
    parser.add_argument('--config', type=Path, default=ROOT / 'competiciones.txt')
    args = parser.parse_args()
    config = read_config(args.config)
    cache_path = ROOT / 'data/cache.json'
    cache = json.loads(cache_path.read_text()) if cache_path.exists() else {'groups': {}, 'stats': {}, 'teams': []}
    errors = []
    refreshed = 0
    adapter = FBCV(config[0]['url'])
    def fetch(row):
        try:
            return row, adapter.group(row['url']), None
        except Exception as e:
            return row, None, str(e)
    active = {}
    raw_matches = {}
    aliases = {}
    downloaded_groups = set()
    for i, (row, group, error) in enumerate(parallel(fetch, config), 1):
        print(f"[{i}/{len(config)}] {row['category']}: {'error' if error else 'descargado'}", flush=True)
        if error:
            errors.append(f"{row['category']}: {error}")
            group = cache['groups'].get(row['url'])
        if not group:
            continue
        try:
            matches = group_matches(group)
            official_id = resolve_team(matches, row['name'])
            example = next(m for m in matches if official_id in (str(m['idLocalTeam']), str(m['idVisitorTeam'])))
            side = 'local' if str(example['idLocalTeam']) == official_id else 'visitor'
            uuid = example.get(f'{side}TeamUuid')
            existing = next((t for t in cache['teams'] if official_id in t.get('officialIds', [t['id']]) or (uuid and t.get('uuid') == uuid)), None)
            tid = existing['id'] if existing else official_id
            team = active.setdefault(tid, {'id': tid, 'uuid': uuid, 'name': row['name'], 'category': group['group']['categoryName'], 'officialIds': list(existing.get('officialIds', [tid])) if existing else [official_id], 'competitions': []})
            if official_id not in team['officialIds']:
                team['officialIds'].append(official_id)
            aliases[official_id] = tid
            team['competitions'].append({'url': row['url'], 'groupId': group['group']['idGroup'], 'category': group['group']['categoryName'], 'phase': group['group']['competitionName'], 'group': group['group']['nameGroup']})
            if not error:
                cache['groups'][row['url']] = group
                downloaded_groups.add(str(group['group']['idGroup']))
                refreshed += 1
            for m in matches:
                if official_id in (str(m['idLocalTeam']), str(m['idVisitorTeam'])):
                    raw_matches[str(m['idMatch'])] = m
        except Exception as e:
            errors.append(f"{row['category']}: {e}")
    # Preserve previous validated records on any failed/ambiguous import.
    for team in cache['teams']:
        if team['id'] not in active and errors:
            active[team['id']] = team
            for aid in team.get('officialIds', [team['id']]):
                aliases[aid] = team['id']
    previous_raw = cache.get('matches', {})
    for mid, m in previous_raw.items():
        if mid not in raw_matches and str(m.get('idGroup')) not in downloaded_groups and any(str(m[k]) in aliases for k in ('idLocalTeam', 'idVisitorTeam')):
            raw_matches[mid] = m
    for m in raw_matches.values():
        m.pop('liveScore', None)
    live = [m for m in raw_matches.values() if in_progress(m)]
    if live:
        try:
            scores = adapter.live_scores()
            for m in live:
                if str(m['adGameId']) in scores:
                    m['liveScore'] = scores[str(m['adGameId'])]
        except Exception as e:
            errors.append(f'Marcadores en juego: {e}')
    normalized = {mid: normalize_match(m) for mid, m in raw_matches.items()}
    jobs = [m for mid, m in raw_matches.items() if normalized[mid]['status'] == 'Finalizado']
    def fetch_stats(m):
        try:
            return m, adapter.stats(m), None
        except Exception as e:
            return m, None, str(e)
    downloaded_stats = 0
    for i, (m, stats, error) in enumerate(parallel(fetch_stats, jobs), 1):
        mid = str(m['idMatch'])
        print(f"Estadísticas [{i}/{len(jobs)}]: partido {mid}", flush=True)
        if error:
            errors.append(f'Estadísticas {mid}: {error}')
        elif stats is not None:
            # Keep only fields required for review and aggregation; no photos or unrelated metadata.
            trimmed = {'idMatchIntern': stats['idMatchIntern'], 'teams': []}
            for t in stats['teams']:
                trimmed['teams'].append({'teamIdExtern': t['teamIdExtern'], 'players': [{k: p[k] for k in ('uuid', 'actorId', 'name', 'gamePlayed', 'starting', 'timePlayed', 'inOutsList', 'data') if k in p} for p in t.get('players', [])]})
            cache['stats'][mid] = trimmed
            downloaded_stats += 1
        else:
            # A successful empty response is a published withdrawal/correction.
            cache['stats'].pop(mid, None)
    records = {}
    for mid, m in normalized.items():
        raw = raw_matches[mid]
        if m['status'] == 'Finalizado' and mid in cache['stats']:
            for side in ('homeId', 'awayId'):
                official_id = m[side]
                if official_id in aliases:
                    records[f'{mid}:{aliases[official_id]}'] = normalize_players(cache['stats'][mid], m, official_id)
        for side in ('homeId', 'awayId'):
            m[side] = aliases.get(m[side], m[side])
    teams = list(active.values())
    if not teams:
        raise ValueError('No se ha recuperado ningún equipo; se conserva la publicación anterior')
    matches = sorted(normalized.values(), key=lambda m: (m['date'] or '', m['id']))
    players, coverage = aggregate(teams, matches, records)
    now = datetime.now(ZoneInfo('Europe/Madrid')).isoformat(timespec='seconds')
    summary = {'competitionsUpdated': refreshed, 'matches': len(matches), 'statsUpdated': downloaded_stats, 'players': len(players), 'errors': errors}
    snapshot = {'season': '2026/27', 'updatedAt': now, 'lastCompleteUpdate': now if not errors else cache.get('lastCompleteUpdate'), 'teams': teams, 'matches': matches, 'players': players, 'coverage': coverage, 'summary': summary}
    cache.update({'teams': teams, 'matches': raw_matches, 'lastCompleteUpdate': snapshot['lastCompleteUpdate']})
    atomic_json(cache_path, cache)
    atomic_json(ROOT / 'site/data.json', snapshot)
    atomic_json(ROOT / 'data/update-report.json', {'attemptedAt': now, **summary})
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 2 if errors else 0

if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception as e:
        print(f'Actualización cancelada; datos guardados intactos: {e}', file=sys.stderr)
        sys.exit(1)

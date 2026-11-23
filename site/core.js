export function madridToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const get = type => parts.find(p => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
export function shiftDate(day, amount) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + amount);
  return d.toISOString().slice(0,10);
}
export function monday(day) {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  return shiftDate(day, -((weekday + 6) % 7));
}
export function weeklyRows(teams, matches, start) {
  const end = shiftDate(start, 6);
  return teams.flatMap(team => {
    const games = matches.filter(m => [m.homeId,m.awayId].includes(team.id) && m.date && m.date.slice(0,10) >= start && m.date.slice(0,10) <= end);
    return games.length ? games.map(match => ({team,match})) : [{team,match:null}];
  });
}
export function sortMatches(rows, key = 'date', direction = 1) {
  const value = row => {
    const m=row.match, home=m?.homeId===row.team.id;
    if(key==='homeTeam')return m.home;
    if(key==='awayTeam')return m.away;
    if(key==='team')return row.team.name;
    if(key==='rival')return home?m.away:m.home;
    if(key==='home')return home?0:1;
    if(key==='result')return ['Finalizado','En juego'].includes(m.status)?(home?m.homeScore:m.awayScore):null;
    return m.date;
  };
  return [...rows].sort((a,b) => {
    if (!a.match) return b.match ? 1 : 0;
    if (!b.match) return -1;
    const av=value(a),bv=value(b);
    if(av==null)return bv==null?0:1;
    if(bv==null)return -1;
    const comparison=typeof av==='string'?av.localeCompare(bv,'es'):av-bv;
    return comparison*direction || (a.match.date||'').localeCompare(b.match.date||'');
  });
}
export function freeThrowPercentage(row) {
  const made=row.totals.ftMade,attempted=row.totals.ftAttempted;
  return made==null||attempted==null||attempted<=0?null:100*made/attempted;
}
export function accumulatePlayers(players) {
  const people=new Map();
  players.forEach((player,index)=>{
    // The updater uses match: IDs when no official UUID is available.
    const verified=player.id&&!player.id.startsWith('match:');
    const key=JSON.stringify(verified?['official',player.id]:['separate',index]);
    if(!people.has(key))people.set(key,{id:player.id,name:player.name,teamIds:[],games:0,totals:{},counts:{},averages:{}});
    const row=people.get(key);
    if(!row.teamIds.includes(player.teamId))row.teamIds.push(player.teamId);
    row.games+=player.games;
    for(const [metric,value] of Object.entries(player.totals)){
      row.counts[metric]=(row.counts[metric]||0)+(player.counts[metric]||0);
      row.totals[metric]=value==null?(row.totals[metric]??null):(row.totals[metric]??0)+value;
    }
  });
  return [...people.values()].map(row=>{
    row.averages=Object.fromEntries(Object.entries(row.totals).map(([metric,value])=>[metric,row.counts[metric]?value/row.counts[metric]:null]));
    return row;
  });
}
export function sortRows(rows, key, direction, mode) {
  return [...rows].sort((a,b) => {
    const value = row => key === 'name' ? row.name : key === 'games' ? row.games : key === 'ftPercentage' ? freeThrowPercentage(row) : row[mode][key];
    const av = value(a), bv = value(b);
    if (av == null) return bv == null ? a.name.localeCompare(b.name,'es') : 1;
    if (bv == null) return -1;
    const comparison = typeof av === 'string' ? av.localeCompare(bv,'es') : av-bv;
    return comparison * direction || a.name.localeCompare(b.name,'es');
  });
}

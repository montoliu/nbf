import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {madridToday,monday,shiftDate,weeklyRows,sortRows,sortMatches,freeThrowPercentage,accumulatePlayers} from '../site/core.js';

test('lunes y domingo, cambio de año y DST en Madrid',()=>{
  assert.equal(monday('2026-10-18'),'2026-10-12');
  assert.equal(monday('2026-10-19'),'2026-10-19');
  assert.equal(monday('2027-01-01'),'2026-12-28');
  assert.equal(shiftDate('2026-10-19',6),'2026-10-25');
  assert.equal(madridToday(new Date('2026-10-14T22:30:00Z')),'2026-10-15');
  assert.equal(madridToday(new Date('2026-10-25T23:30:00Z')),'2026-10-26');
});
test('equipo sin partido, múltiples partidos y fecha vigente de aplazado',()=>{
  const teams=[{id:'a'},{id:'b'}];
  const matches=[{id:'1',homeId:'a',awayId:'x',date:'2026-10-13 20:00:00'},{id:'2',homeId:'x',awayId:'a',date:'2026-10-18 12:00:00'},{id:'3',homeId:'a',awayId:'x',date:'2026-10-24 12:00:00',status:'Aplazado'}];
  const rows=weeklyRows(teams,matches,'2026-10-12');
  assert.equal(rows.length,3);
  assert.equal(rows.filter(r=>r.match).length,2);
  assert.equal(rows.find(r=>r.team.id==='b').match,null);
  assert.equal(weeklyRows(teams,matches,'2026-10-19')[0].match.id,'3');
});
test('orden numérico y datos ausentes al final en ambas direcciones',()=>{
  const rows=[{name:'A',totals:{points:0}},{name:'B',totals:{points:null}},{name:'C',totals:{points:23}}];
  assert.deepEqual(sortRows(rows,'points',-1,'totals').map(r=>r.name),['C','A','B']);
  assert.deepEqual(sortRows(rows,'points',1,'totals').map(r=>r.name),['A','C','B']);
});
test('publicación real: equipos configurados, exclusiones, partido 61–65 y convocada sin participación',()=>{
  const data=JSON.parse(readFileSync(new URL('../site/data.json',import.meta.url)));
  const config=readFileSync(new URL('../competiciones.txt',import.meta.url),'utf8').trim().split('\n');
  assert.equal(data.teams.length,config.length);
  assert.equal(data.teams.length,14);
  assert.equal(data.teams.filter(t=>t.category.startsWith('Infantil')).length,4);
  assert.equal(data.teams.filter(t=>t.category.startsWith('Alevín')).length,3);
  assert.equal(data.teams.filter(t=>t.category.startsWith('Benjamín')).length,2);
  assert.equal(data.teams.some(t=>/LF CHALLENGE|LLVAL/i.test(t.category)),false);
  assert.equal(data.matches.length,new Set(data.matches.map(m=>m.id)).size);
  const match=data.matches.find(m=>m.id==='66176');
  assert.equal(match.homeScore,61);assert.equal(match.awayScore,65);
  const players=data.players.filter(p=>p.teamId==='10410');
  assert.equal(players.reduce((sum,p)=>sum+(p.totals.points??0),0),61);
  assert.equal(players.reduce((sum,p)=>sum+(p.totals.minutes??0),0),200);
  const mar=players.find(p=>p.name==='MAR CONDE BARBERA');
  assert.equal(mar.games,0);assert.equal(mar.totals.points,null);
  const sofia=players.find(p=>p.name==='SOFÍA DOMÍNGUEZ MONTERDE');
  assert.equal(sofia.totals.points,23);assert.equal(sofia.averages.points,23);
  assert.equal(sofia.totals.twoMade,6);
  assert.equal(sofia.totals.twoAttempted,6);
  assert.equal(sofia.totals.threeMade,1);
  assert.equal(sofia.totals.threeAttempted,1);
  assert.equal(sofia.averages.twoAttempted,6);
  assert.equal(sofia.totals.ftAttempted,11);
  for(const m of data.matches.filter(m=>m.status==='Pendiente')){
    assert.equal(m.homeScore,null);assert.equal(m.awayScore,null);
  }
});

test('cabeceras de partidos: ambos sentidos y ausencias al final',()=>{
 const a={id:'a',name:'Azul'},b={id:'b',name:'Blanco'},c={id:'c',name:'Rosa'};
 const rows=[{team:c,match:null},{team:a,match:{id:'late',homeId:'a',home:'Azul',away:'Zeta',date:'2026-10-18 18:00',status:'Pendiente'}},{team:b,match:{id:'early',homeId:'x',home:'Alfa',away:'Blanco',date:'2026-10-17 10:00',status:'Finalizado',homeScore:80,awayScore:60}},{team:a,match:{id:'home',homeId:'a',home:'Azul',away:'Beta',date:'2026-10-17 12:00',status:'Finalizado',homeScore:70,awayScore:50}}];
 const ids=(key,d=1)=>sortMatches(rows,key,d).map(r=>r.match?.id??'none');
 assert.deepEqual(ids('date'),['early','home','late','none']);
 assert.deepEqual(ids('date',-1),['late','home','early','none']);
 assert.deepEqual(ids('team'),['home','late','early','none']);
 assert.deepEqual(ids('rival'),['early','home','late','none']);
 assert.deepEqual(ids('home'),['home','late','early','none']);
 assert.deepEqual(ids('home',-1),['early','home','late','none']);
 assert.deepEqual(ids('result'),['early','home','late','none']);
 assert.deepEqual(ids('result',-1),['home','early','late','none']);
 assert.equal(rows[0].match,null);
});

test('TL percentage uses season totals in both views, preserves zero and leaves no attempts undefined',()=>{
 const rows=[{name:'A',totals:{ftMade:8,ftAttempted:11}},{name:'B',totals:{ftMade:0,ftAttempted:2}},{name:'C',totals:{ftMade:0,ftAttempted:0}},{name:'D',totals:{ftMade:null,ftAttempted:null}}];
 assert.equal(freeThrowPercentage(rows[0]),800/11);
 assert.equal(freeThrowPercentage(rows[1]),0);
 assert.equal(freeThrowPercentage(rows[2]),null);
 assert.equal(freeThrowPercentage(rows[3]),null);
 for(const mode of ['totals','averages'])assert.deepEqual(sortRows(rows,'ftPercentage',-1,mode).map(r=>r.name),['A','B','C','D']);
});

test('player accumulation merges official identities, sums denominators and keeps unknown identities apart',()=>{
 const record=(id,name,teamId,games,points,pointGames,made,attempted)=>({id,name,teamId,games,totals:{points,ftMade:made,ftAttempted:attempted,minutes:null},counts:{points:pointGames,ftMade:games,ftAttempted:games,minutes:0}});
 const input=[record('official-1','Sofía','a',1,23,1,8,11),record('official-1','Sofía Domínguez','b',2,10,2,1,4),record('official-2','Sofía','c',1,0,1,0,2),record('match:1:2','Ana','a',0,null,0,null,null),record('match:1:2','Ana','b',0,null,0,null,null)];
 const before=structuredClone(input),rows=accumulatePlayers(input);
 assert.equal(rows.length,4);
 const sofia=rows[0];
 assert.deepEqual(sofia.teamIds,['a','b']);assert.equal(sofia.games,3);
 assert.equal(sofia.totals.points,33);assert.equal(sofia.counts.points,3);assert.equal(sofia.averages.points,11);
 assert.equal(freeThrowPercentage(sofia),60);
 assert.equal(sofia.averages.ftMade,3);
 assert.equal(sofia.totals.minutes,null);assert.equal(sofia.averages.minutes,null);
 assert.equal(rows[1].totals.points,0);assert.equal(rows[2].games,0);
 assert.deepEqual(input,before);
 const filtered=accumulatePlayers(input.filter(p=>p.teamId==='a'));
 assert.equal(filtered[0].totals.points,23);assert.deepEqual(filtered[0].teamIds,['a']);
});

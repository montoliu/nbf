import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1] / 'scripts'))
from model import aggregate, normalize_match, normalize_players, METRICS

class ModelTests(unittest.TestCase):
    def test_averages_denominators_and_corrections(self):
        teams=[{'id':'a'}]
        matches=[{'id':str(i),'homeId':'a','awayId':'x','status':'Finalizado'} for i in range(3)]
        def record(points,minutes):
            metrics={k:None for k in METRICS};metrics.update(points=points,minutes=minutes)
            return [{'id':'u','name':'Ana','played':True,'metrics':metrics}]
        records={'0:a':record(10,20),'1:a':record(0,None)}
        rows,coverage=aggregate(teams,matches,records)
        self.assertEqual(rows[0]['games'],2)
        self.assertEqual(rows[0]['averages']['points'],5)
        self.assertEqual(rows[0]['averages']['minutes'],20)
        self.assertEqual(coverage['a'],{'available':2,'finished':3})
        records['0:a']=record(14,20)
        corrected,_=aggregate(teams,matches,records)
        self.assertEqual(corrected[0]['totals']['points'],14)
        self.assertEqual(corrected[0]['averages']['points'],7)

    def test_roster_not_participation_and_identity(self):
        stats={'teams':[{'teamIdExtern':'a','players':[{'uuid':'one','name':'Ana','gamePlayed':0,'timePlayed':0,'data':{'score':0}},{'uuid':'two','name':'Ana','gamePlayed':1,'timePlayed':10,'data':{'score':0}}]}]}
        players=normalize_players(stats,{'id':'1','statsMode':'FULL'},'a')
        self.assertFalse(players[0]['played']);self.assertTrue(players[1]['played'])
        matches=[{'id':'1','homeId':'a','awayId':'b','status':'Finalizado'}]
        rows,_=aggregate([{'id':'a'}],matches,{'1:a':players})
        self.assertEqual(len(rows),2)
        self.assertIsNone(rows[0]['totals']['points'])
        self.assertEqual(rows[1]['totals']['points'],0)

    def test_pending_zero_and_postponed(self):
        raw={'idMatch':'1','idLocalTeam':'a','idVisitorTeam':'b','nameLocalTeam':'A','nameVisitorTeam':'B','state':'0','localScore':'0','visitorScore':'0','resultsVisibles':True,'matchDay':'2026-11-01 10:00:00'}
        m=normalize_match(raw)
        self.assertEqual(m['status'],'Pendiente');self.assertIsNone(m['homeScore'])
        raw['state']='4';self.assertEqual(normalize_match(raw)['status'],'Aplazado')
        raw['state']='1';self.assertEqual(normalize_match(raw)['homeScore'],0)

    def test_live_scores_require_official_start_and_never_imply_a_final_result(self):
        raw={'idMatch':'1','idLocalTeam':'a','idVisitorTeam':'b','nameLocalTeam':'A','nameVisitorTeam':'B','state':'0','localScore':80,'visitorScore':70,'resultsVisibles':True,'matchStartedHour':'2026-11-15 10:01:00','adGameId':'123','permissions':{'public':{'dmrVisibleStream':'1'}},'liveScore':{'scoreLocal':0,'scoreVisitor':2}}
        live=normalize_match(raw)
        self.assertEqual((live['status'],live['homeScore'],live['awayScore']),('En juego',0,2))
        self.assertIsNone(normalize_match({**raw,'liveScore':None})['homeScore'])
        self.assertEqual(normalize_match({**raw,'matchStartedHour':None})['status'],'Pendiente')
        self.assertEqual(normalize_match({**raw,'state':'1'})['homeScore'],80)

if __name__=='__main__':unittest.main()

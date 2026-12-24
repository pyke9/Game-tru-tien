import { getItem, weaponFor } from '../shared/data/items';
import { FARM_MONSTER, tierForLevel } from '../shared/balance';
import { startTestServer } from './helpers';
import { lastDailyReset } from '../shared/serverTime';
import fc from 'fast-check';
import { PBT_PARAMS, levelArb, sectIdArb, characterRecordArb } from './arbitraries';
import { CharacterStore, migrateRecord } from '../server/characterStore';
import { sectSkills } from '../shared/data/skills';
import { getSect } from '../shared/data/sects';
import { dailyById, dailyList } from '../shared/data/dailyQuests';
import { maxSkillLevel } from '../shared/skillScaling';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { it, expect } from 'vitest';
import { openDb } from '../server/db';
import { createLogger } from '../server/logger';
import { ServerStateStore } from '../server/serverState';

it('backs up schema 3 and keeps existing records during migration 4', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'vtl-v3-'));
  const log = createLogger({level:'error',console:false});
  let db = openDb(dir, log);
  try {
    db.exec(`DROP TABLE server_state;
      PRAGMA user_version=3;
      INSERT INTO accounts VALUES(1,'a','a','hash',0,'today',NULL);
      INSERT INTO characters VALUES(1,1,'A','a','{}','today','today');
      INSERT INTO guilds VALUES(1,'A','a','','today'),(2,'B','b','','today');
      INSERT INTO guild_wars VALUES(1,1,2,'A','B',3,4,'today',123,NULL,NULL);`);
    const rows = () => ['accounts','characters','guilds','guild_wars'].map(t => db.prepare('SELECT * FROM '+t).all());
    const before = rows();
    db.close();
    db = openDb(dir,log);
    expect(fs.readdirSync(dir).some(n => n.includes('.before-v4-'))).toBe(true);
    expect(rows()).toEqual(before);
    const state = new ServerStateStore(db);
    state.set('a_b',{ok:true});
    state.set('axb',{ok:false});
    expect(state.listByPrefix('a_')).toEqual([{key:'a_b',value:{ok:true}}]);
  } finally {
    if (db.open) db.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
});

it('Property 100: old saves receive empty collections and the correct unlocked skill budget', () => {
  fc.assert(fc.property(levelArb,sectIdArb,(level,sectId) => {
    const r = migrateRecord({name:'Legacy',sectId,level});
    expect(r.daily).toBeUndefined();
    expect(r).toMatchObject({mounts:[],pets:[],activePet:null,dao:null,skillResets:0,
      achievements:{earned:[],progress:{},title:null},skillPoints:level-1});
    const unlocked = sectSkills(sectId).filter(sk=>sk.unlockLevel<=level);
    expect(r.skillLevels).toEqual(Object.fromEntries(unlocked.map(sk=>[sk.id,1])));
  }),PBT_PARAMS);
});

it('Property 101: filter retired ids, refund only removed ranks and report the character id', () => {
  fc.assert(fc.property(sectIdArb,fc.integer({min:31,max:60}),fc.integer({min:2,max:6}),fc.nat(),
    (sectId,level,rank,id) => {
      const log = createLogger({console:false});
      const warnings: unknown[] = [];
      log.warn = (_,data)=>warnings.push(data);
      const sk = sectSkills(sectId).find(s=>s.slot===1)!;
      const daily = dailyList(level,id,0)!;
      daily.quests[0].id = 'missing';
      const r = migrateRecord({id,name:'Retired',level,sectId,dao:'missing',daily,
        mounts:['van_ma','missing'],pets:[{id:'missing',level:1,exp:0}],activePet:'missing',
        achievements:{earned:['level_10','missing'],title:'missing',progress:{level}},
        skillLevels:{[sk.id]:2,missing:rank},skillPoints:level-1-rank},log);
      expect(r).toMatchObject({mounts:['van_ma'],pets:[],activePet:null,dao:null,
        achievements:{earned:['level_10'],title:null},skillPoints:level-2});
      expect(r.daily?.quests).toEqual(daily.quests.slice(1));
      expect(r.skillLevels![sk.id]).toBe(2);
      expect(r.skillLevels).not.toHaveProperty('missing');
      expect(warnings).toContainEqual(expect.objectContaining({id}));
    }),PBT_PARAMS);
});

it('Property 102: malformed ranks or balance reset for free without consuming a reset', () => {
  fc.assert(fc.property(sectIdArb,fc.integer({min:15,max:60}),fc.constantFrom(0,-1,1.5,11,Infinity,NaN,2),
    (sectId,level,rank) => {
      const sk = sectSkills(sectId).find(s=>s.slot===1)!;
      const log = createLogger({console:false});
      const warnings: unknown[] = [];
      log.warn = (_,data)=>warnings.push(data);
      const r = migrateRecord({id:88,name:'Broken',level,sectId,skillLevels:{[sk.id]:rank},
        skillPoints:rank===2 ? level : level-rank,skillResets:4,gold:321},log);
      expect(warnings).toContainEqual(expect.objectContaining({id:88}));
      expect(Object.values(r.skillLevels!).every(n=>n===1)).toBe(true);
      expect(r).toMatchObject({skillPoints:level-1,skillResets:4,gold:321});
    }),PBT_PARAMS);
});

it('Property 103: SQLite write, flush and cold read preserve valid state', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'vtl-roundtrip-'));
  const log = createLogger({console:false});
  const db = openDb(dir,log);
  try {
    const writer = new CharacterStore(db,log);
    const saved = writer.create(null,migrateRecord({name:'RoundTrip',sectId:'lang_tieu',level:1}));
    fc.assert(fc.property(characterRecordArb,fc.nat(),(raw,seed)=>{
      const {level,sectId} = raw;
      const dao = level>=31 ? getSect(sectId)!.daoPaths[seed%3].id : null;
      const unlocked = sectSkills(sectId,dao).filter(sk=>sk.unlockLevel<=level);
      const levels = Object.fromEntries(unlocked.map(s=>[s.id,1]));
      const rank = maxSkillLevel(level);
      levels[unlocked.find(s=>s.slot===1)!.id] = rank;
      const daily = dailyList(level,saved.id,0);
      if (daily) {
        daily.chestClaimed = seed%2===0;
        for (const [i,q] of daily.quests.entries()) {
          const count = dailyById.get(q.id)!.goal.count;
          q.done = daily.chestClaimed || i===0;
          q.progress = q.done ? count : seed%count;
        }
      }
      const expected = {...raw,x:raw.x || 0,z:raw.z || 0,id:saved.id,name:saved.name,accountId:null,dao,skillLevels:levels,
        skillPoints:level-rank,skillResets:seed%5,mounts:['van_ma'],daily,
        pets:[{id:'linh_ho',level:1,exp:0},{id:'linh_ho#2',level:Math.min(10,level),exp:level>10?(seed%249)/5:0}],
        activePet:level>=15?'linh_ho#2':null,petReadyAt:seed,
        achievements:{earned:['quest_1'],progress:{quest:1},title:'title_quest_1'},
        bossRewards:{date:'2026-11-10T22:00:00.000Z',count:seed%3}};
      writer.put(expected);
      writer.flush();
      const loaded = new CharacterStore(db,log).get(saved.id);
      expect(loaded).toEqual(expected);
    }),PBT_PARAMS);
  } finally {
    db.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
});

it('replacing a retired daily objective keeps completion and the paid chest',async()=>{
  const now = Date.UTC(2026,1,1,12);
  const env = await startTestServer({spawnMonsters:false});
  try {
    const {w} = await env.join('DailyRepair');
    const world = env.server.world;
    const p = world.sessions.get(w.selfId)!;
    p.level = 40;
    const daily = dailyList(p.level,7,lastDailyReset(now))!;
    for (const q of daily.quests) {
      q.done = true;
      q.progress = dailyById.get(q.id)!.goal.count;
    }
    daily.quests[1].id = 'retired';
    daily.chestClaimed = true;
    p.record.daily = migrateRecord({...p.record,daily}).daily;
    world.daily.ensureForPlayer(p,now);
    expect(p.record.daily?.quests).toHaveLength(5);
    expect(p.record.daily?.quests.filter(q=>q.done)).toHaveLength(4);
    expect(p.record.daily?.chestClaimed).toBe(true);
  } finally { await env.close(); }
});

it('Property 47: changing live prices, gear bonuses and monster XP preserves stored characters',()=>{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'vtl-balance-'));
  const log = createLogger({console:false});
  const db = openDb(dir,log);
  try {
    const store = new CharacterStore(db,log);
    const saved = store.create(null,migrateRecord({name:'BalanceSave',level:1,sectId:'lang_tieu'}));
    fc.assert(fc.property(characterRecordArb,fc.integer({min:1,max:999}),(raw,delta)=>{
      const weapon = weaponFor(raw.sectId,tierForLevel(raw.level));
      const eq = {weapon};
      const enh = {weapon:3};
      store.put({...raw,name:saved.name,id:saved.id,accountId:null,eq,enh});
      store.flush();
      const def = getItem(weapon)!;
      const {buy,bonus} = def;
      const xp = FARM_MONSTER.expBase;
      try {
        def.buy = buy+delta;
        def.bonus = {...bonus,maxHp:delta};
        FARM_MONSTER.expBase = xp+delta;
        const loaded = new CharacterStore(db,log).get(saved.id)!;
        expect(loaded.level).toBe(raw.level);
        expect(loaded.bag).toEqual(raw.bag);
        expect(loaded.eq).toEqual(eq);
        expect(loaded.enh).toEqual(enh);
      } finally {
        def.buy = buy;
        def.bonus = bonus;
        FARM_MONSTER.expBase = xp;
      }
    }),PBT_PARAMS);
  } finally {
    db.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
});

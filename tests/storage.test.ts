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

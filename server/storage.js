import fs from 'node:fs/promises';
import path from 'node:path';

// The legacy JSON/JSONB record shape is retained. Roles live outside client state.
export function memoryStorage(seed = {}) {
  const records = new Map(Object.entries(seed).filter(([key]) => key !== 'teams'));
  const teams = new Map(Object.entries(seed.teams || {}));
  const clone = value => value == null ? null : structuredClone(value);
  return {
    kind:'memory',
    async get(sub) { return clone(records.get(sub)); },
    async put(sub, record) { records.set(sub, clone(record)); },
    async getTeam(id) { return clone(teams.get(id)); },
    async putTeam(team) { teams.set(team.id, clone(team)); },
    async listTeams() { return clone([...teams.values()]); },
    async listRecords() { return clone([...records.values()]); },
    snapshot() { return { ...Object.fromEntries(records), teams:Object.fromEntries(teams) }; },
    async close() {},
  };
}

export async function createStorage({ databaseUrl = '', dataFile } = {}) {
  if (databaseUrl) {
    const { default:pg } = await import('pg');
    const pool = new pg.Pool({connectionString:databaseUrl});
    await pool.query('CREATE TABLE IF NOT EXISTS user_state (sub TEXT PRIMARY KEY, data JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())');
    await pool.query('CREATE TABLE IF NOT EXISTS teams (id TEXT PRIMARY KEY, data JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())');
    // A duplicate legacy code must be repaired by the owner before this constraint can be installed.
    await pool.query("CREATE UNIQUE INDEX IF NOT EXISTS teams_join_code ON teams ((data->>'joinCode'))");
    return {
      kind:'postgres',
      async get(sub) { return (await pool.query('SELECT data FROM user_state WHERE sub=$1',[sub])).rows[0]?.data || null; },
      async put(sub, record) { await pool.query('INSERT INTO user_state(sub,data) VALUES($1,$2) ON CONFLICT(sub) DO UPDATE SET data=EXCLUDED.data,updated_at=now()',[sub,JSON.stringify(record)]); },
      async getTeam(id) { return (await pool.query('SELECT data FROM teams WHERE id=$1',[id])).rows[0]?.data || null; },
      async putTeam(team) { await pool.query('INSERT INTO teams(id,data) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET data=EXCLUDED.data,updated_at=now()',[team.id,JSON.stringify(team)]); },
      async listTeams() { return (await pool.query('SELECT data FROM teams')).rows.map(row=>row.data); },
      async listRecords() { return (await pool.query('SELECT data FROM user_state')).rows.map(row=>row.data); },
      async close() { await pool.end(); },
    };
  }
  let seed = {};
  try { seed = JSON.parse(await fs.readFile(dataFile,'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw new Error('Saved state could not be read. Restore the data file before starting.'); }
  const store = memoryStorage(seed);
  let pending = Promise.resolve();
  const persist = () => {
    const snapshot = JSON.stringify(store.snapshot());
    pending = pending.catch(()=>{}).then(async () => {
      await fs.mkdir(path.dirname(dataFile),{recursive:true,mode:0o700});
      const temp = `${dataFile}.tmp`;
      await fs.writeFile(temp,snapshot,{mode:0o600});
      await fs.chmod(temp,0o600);
      await fs.rename(temp,dataFile);
    });
    return pending;
  };
  return {...store,kind:'file',
    async put(sub, record) { await store.put(sub,record); await persist(); },
    async putTeam(team) { await store.putTeam(team); await persist(); },
    async close() { await pending; },
  };
}

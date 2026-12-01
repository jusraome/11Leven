const path = require('path');
const { Pool, types } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

// Convertir tipos de PostgreSQL a valores JSON limpios para la API y la interfaz:
// 20 = BIGINT (COUNT), 1700 = NUMERIC (ROUND/AVG), 1082 = DATE, 1083 = TIME, 1114 = TIMESTAMP
types.setTypeParser(20, (val) => (val === null ? null : Number(val)));
types.setTypeParser(1700, (val) => (val === null ? null : Number(val)));
types.setTypeParser(1082, (val) => val);
types.setTypeParser(1083, (val) => (val ? val.slice(0, 5) : val));
types.setTypeParser(1114, (val) => (val ? val.slice(0, 19) : val));

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || '11leven',
  max: 10,
  idleTimeoutMillis: 30000
});

const originalQuery = pool.query.bind(pool);
pool.query = async (text, params) => {
  const inicio = Date.now();
  try {
    const res = await originalQuery(text, params);
    const ms = Date.now() - inicio;
    const sqlLimpio = String(text).replace(/\s+/g, ' ').trim();
    console.log(`[SQL] (${ms} ms, ${res.rowCount ?? 0} filas) ${sqlLimpio}`);
    if (params?.length) console.log('      Params:', params);
    return res;
  } catch (err) {
    console.error(`[SQL ERROR] ${err.code || ''} ${err.message}`);
    throw err;
  }
};

module.exports = pool;

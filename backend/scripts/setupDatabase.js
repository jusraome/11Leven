const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

function resolveSqlDir() {
  const candidates = [
    path.join(__dirname, '..', '..', 'sql'),
    path.join(__dirname, '..', '..', '..', '..', 'sql')
  ];
  const found = candidates.find((dir) => fs.existsSync(path.join(dir, '01_create.sql')));
  if (!found) throw new Error('No se encontró la carpeta /sql/ con los scripts del proyecto.');
  return found;
}

async function ensureDatabaseExists(dbName) {
  const adminClient = new Client({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    database: 'postgres'
  });
  await adminClient.connect();
  try {
    const { rows } = await adminClient.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (!rows.length) {
      const safeName = dbName.replace(/"/g, '""');
      await adminClient.query(`CREATE DATABASE "${safeName}" WITH ENCODING 'UTF8'`);
      console.log(`Base de datos "${dbName}" creada en PostgreSQL.`);
    }
  } finally {
    await adminClient.end();
  }
}

async function setup() {
  const dbName = process.env.DB_NAME || '11leven';
  await ensureDatabaseExists(dbName);

  const sqlDir = resolveSqlDir();
  const scripts = [
    '01_create.sql',
    '02_datos.sql',
    '03_procedimientos_triggers.sql',
    '04_vistas_indices.sql'
  ];

  const client = new Client({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    database: dbName
  });

  await client.connect();
  try {
    for (const file of scripts) {
      const content = fs.readFileSync(path.join(sqlDir, file), 'utf8');
      await client.query(content);
      console.log(`Script ejecutado correctamente: ${file}`);
    }
    console.log('Esquema, datos iniciales, triggers, procedimientos, vistas e índices listos en PostgreSQL.');
  } finally {
    await client.end();
  }
}

setup().catch((error) => {
  console.error('No fue posible preparar la base de datos PostgreSQL:', error.message);
  process.exitCode = 1;
});

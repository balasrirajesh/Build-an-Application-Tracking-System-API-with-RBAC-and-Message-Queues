const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  user: process.env.DB_USER || 'ats_user',
  password: process.env.DB_PASSWORD || 'securepassword',
  database: process.env.DB_NAME || 'ats_db',
});

let isInitialized = false;

async function initDb() {
  if (isInitialized) return;
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  
  let retries = 5;
  while (retries > 0) {
    try {
      const client = await pool.connect();
      try {
        await client.query(schemaSql);
        isInitialized = true;
        break;
      } finally {
        client.release();
      }
    } catch (err) {
      retries -= 1;
      if (retries === 0) {
        console.error('Failed to initialize database:', err);
        throw err;
      }
      await new Promise(res => setTimeout(res, 2000));
    }
  }
}

module.exports = {
  pool,
  query: (text, params) => pool.query(text, params),
  initDb
};

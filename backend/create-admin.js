require('dotenv').config();
const { Pool } = require('pg');
const bcrypt = require('bcrypt');

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT,
});

async function createAdmin() {
  const username = 'admin';
  const password = '1234'; 
  const hashed = await bcrypt.hash(password, 10);
  
  try {
    await pool.query(
      'INSERT INTO users (username, password, is_admin) VALUES ($1, $2, $3)',
      [username, hashed, true]
    );
    console.log('Админ создан: admin/1234');
  } catch (err) {
    console.error('Ошибка:', err.message);
  } finally {
    await pool.end();
  }
}

createAdmin();

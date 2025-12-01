require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const axios = require('axios');

const app = express();
const PORT = 5000;

app.use(cors());
app.use(bodyParser.json());

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT,
});

const SECRET = process.env.JWT_SECRET;
const RECAPTCHA_SECRET = process.env.RECAPTCHA_SECRET;

console.log('Database config loaded from .env');
console.log('reCAPTCHA Secret loaded:', RECAPTCHA_SECRET ? 'YES' : 'NO');

// Middleware для проверки JWT
function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ message: 'No token provided' });

  const token = authHeader.split(' ')[1];
  jwt.verify(token, SECRET, (err, user) => {
    if (err) return res.status(403).json({ message: 'Invalid token' });
    req.user = user;
    next();
  });
}

// Middleware для проверки админа
function adminMiddleware(req, res, next) {
  if (!req.user.isAdmin) return res.status(403).json({ message: 'Admins only' });
  next();
}

// Логин с проверкой reCAPTCHA v3
app.post('/login', async (req, res) => {
  const { username, password, recaptchaToken } = req.body;

  console.log('Login attempt:', { username, recaptchaToken: recaptchaToken ? 'received' : 'missing' });

  if (!username || !password) {
    return res.status(400).json({ message: 'Username and password are required' });
  }

  if (!recaptchaToken) {
    return res.status(400).json({ message: 'reCAPTCHA token is required' });
  }

  // Проверка reCAPTCHA на Google сервере
  try {
    console.log('Verifying reCAPTCHA token...');
    const verification = await axios.post(
      'https://www.google.com/recaptcha/api/siteverify',
      null,
      {
        params: {
          secret: RECAPTCHA_SECRET,
          response: recaptchaToken,
        },
      }
    );

    const { success, score, action } = verification.data;

    console.log('reCAPTCHA response:', { success, score, action });

    if (!success) {
      console.log('reCAPTCHA failed: success=false');
      return res.status(400).json({ message: 'reCAPTCHA verification failed' });
    }

    if (score < 0.5) {
      console.log('reCAPTCHA failed: score too low', score);
      return res.status(400).json({ message: 'reCAPTCHA score too low - suspected bot activity' });
    }

    console.log('reCAPTCHA passed, proceeding with login...');
  } catch (error) {
    console.error('reCAPTCHA verification error:', error.message);
    return res.status(500).json({ message: 'reCAPTCHA verification error: ' + error.message });
  }

  // Проверка пользователя в базе
  try {
    const result = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
    const user = result.rows[0];

    if (!user) {
      console.log('User not found:', username);
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      console.log('Invalid password for user:', username);
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username, isAdmin: user.is_admin },
      SECRET,
      { expiresIn: '1h' }
    );

    console.log('Login successful:', username);
    res.json({ token, username: user.username });
  } catch (error) {
    console.error('Login database error:', error);
    res.status(500).json({ message: 'Server error: ' + error.message });
  }
});

// Админ создает пользователя
app.post('/admin/create-user', authMiddleware, adminMiddleware, async (req, res) => {
  const { username, password, isAdmin } = req.body;

  if (!username || !password) {
    return res.status(400).json({ message: 'Username and password are required' });
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    await pool.query(
      'INSERT INTO users (username, password, is_admin) VALUES ($1, $2, $3)',
      [username, hashedPassword, isAdmin || false]
    );
    console.log('User created:', username);
    res.json({ message: 'User created' });
  } catch (error) {
    if (error.code === '23505') {
      res.status(400).json({ message: 'Username already exists' });
    } else {
      console.error('Create user error:', error);
      res.status(500).json({ message: error.message });
    }
  }
});

// Пользователь добавляет текст
app.post('/texts', authMiddleware, async (req, res) => {
  const { text } = req.body;

  if (!text || typeof text !== 'string') {
    return res.status(400).json({ message: 'Text cannot be empty' });
  }

  if (text.length > 5000) {
    return res.status(400).json({ message: 'Text too long (max 5000 characters)' });
  }

  try {
    await pool.query(
      'INSERT INTO texts (user_id, text_content) VALUES ($1, $2)',
      [req.user.id, text]
    );
    console.log('Text added by user:', req.user.id);
    res.json({ message: 'Text saved' });
  } catch (error) {
    console.error('Add text error:', error);
    res.status(500).json({ message: error.message });
  }
});

// Админ видит всех пользователей и их тексты
app.get('/admin/users', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const usersResult = await pool.query('SELECT id, username, is_admin FROM users ORDER BY id');
    const textsResult = await pool.query('SELECT * FROM texts ORDER BY created_at DESC');
    res.json({ users: usersResult.rows, texts: textsResult.rows });
  } catch (error) {
    console.error('Get admin data error:', error);
    res.status(500).json({ message: error.message });
  }
});

// Админ удаляет пользователя
app.delete('/admin/users/:id', authMiddleware, adminMiddleware, async (req, res) => {
  const { id } = req.params;

  if (parseInt(id) === req.user.id) {
    return res.status(400).json({ message: 'You cannot delete yourself' });
  }

  try {
    await pool.query('DELETE FROM users WHERE id = $1', [id]);
    await pool.query('DELETE FROM texts WHERE user_id = $1', [id]);
    console.log('User deleted:', id);
    res.json({ message: 'User and texts deleted' });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({ message: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

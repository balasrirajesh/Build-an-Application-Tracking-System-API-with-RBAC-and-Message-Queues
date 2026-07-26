const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { query } = require('../db');
const { JWT_SECRET } = require('../middleware/auth');

const ALLOWED_ROLES = ['candidate', 'recruiter', 'hiring_manager'];

async function register(req, res) {
  try {
    const { email, password, role, company_id } = req.body;

    if (!email || !password || !role) {
      return res.status(400).json({ error: 'Email, password, and role are required' });
    }

    if (!ALLOWED_ROLES.includes(role)) {
      return res.status(400).json({ error: `Invalid role. Must be one of: ${ALLOWED_ROLES.join(', ')}` });
    }

    let userCompanyId = null;
    if (role === 'recruiter' || role === 'hiring_manager') {
      if (!company_id) {
        return res.status(400).json({ error: 'Recruiters and hiring managers must specify a company_id' });
      }
      const companyRes = await query('SELECT id FROM companies WHERE id = $1', [company_id]);
      if (companyRes.rows.length === 0) {
        return res.status(400).json({ error: 'Specified company_id does not exist' });
      }
      userCompanyId = company_id;
    } else if (role === 'candidate') {
      userCompanyId = null;
    }

    const existingUser = await query('SELECT id FROM users WHERE email = $1', [email.toLowerCase().trim()]);
    if (existingUser.rows.length > 0) {
      return res.status(409).json({ error: 'Email is already registered' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const newUserRes = await query(
      'INSERT INTO users (email, password_hash, role, company_id) VALUES ($1, $2, $3, $4) RETURNING id, email, role, company_id, created_at',
      [email.toLowerCase().trim(), passwordHash, role, userCompanyId]
    );

    return res.status(201).json(newUserRes.rows[0]);
  } catch (err) {
    console.error('Registration error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

async function login(req, res) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const userRes = await query(
      'SELECT id, email, password_hash, role, company_id FROM users WHERE email = $1',
      [email.toLowerCase().trim()]
    );

    if (userRes.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = userRes.rows[0];
    const passwordValid = await bcrypt.compare(password, user.password_hash);

    if (!passwordValid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const payload = {
      id: user.id,
      email: user.email,
      role: user.role,
      company_id: user.company_id
    };

    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '24h' });

    return res.status(200).json({
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        company_id: user.company_id
      }
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  register,
  login
};

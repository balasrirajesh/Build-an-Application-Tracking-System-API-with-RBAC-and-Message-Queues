const { query } = require('../db');

async function createCompany(req, res) {
  try {
    const { name } = req.body;
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Company name is required' });
    }

    const existing = await query('SELECT id FROM companies WHERE name = $1', [name.trim()]);
    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'Company name already exists' });
    }

    const result = await query(
      'INSERT INTO companies (name) VALUES ($1) RETURNING id, name, created_at',
      [name.trim()]
    );

    return res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Error creating company:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

async function listCompanies(req, res) {
  try {
    const result = await query('SELECT id, name, created_at FROM companies ORDER BY name ASC');
    return res.status(200).json(result.rows);
  } catch (err) {
    console.error('Error listing companies:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  createCompany,
  listCompanies
};

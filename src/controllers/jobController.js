const { query } = require('../db');

async function createJob(req, res) {
  try {
    const { title, description, status } = req.body;
    const company_id = req.user.company_id;
    const created_by = req.user.id;

    if (!title || !description) {
      return res.status(400).json({ error: 'Title and description are required' });
    }

    if (!company_id) {
      return res.status(403).json({ error: 'Forbidden: Recruiter must belong to a company to create jobs' });
    }

    const jobStatus = status && ['open', 'closed'].includes(status) ? status : 'open';

    const result = await query(
      `INSERT INTO jobs (company_id, title, description, status, created_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, company_id, title, description, status, created_by, created_at`,
      [company_id, title.trim(), description.trim(), jobStatus, created_by]
    );

    return res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Error creating job:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

async function listJobs(req, res) {
  try {
    const result = await query(
      `SELECT j.id, j.company_id, c.name as company_name, j.title, j.description, j.status, j.created_by, j.created_at
       FROM jobs j
       JOIN companies c ON j.company_id = c.id
       ORDER BY j.created_at DESC`
    );
    return res.status(200).json(result.rows);
  } catch (err) {
    console.error('Error listing jobs:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

async function getJobById(req, res) {
  try {
    const { id } = req.params;
    const result = await query(
      `SELECT j.id, j.company_id, c.name as company_name, j.title, j.description, j.status, j.created_by, j.created_at
       FROM jobs j
       JOIN companies c ON j.company_id = c.id
       WHERE j.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found' });
    }

    return res.status(200).json(result.rows[0]);
  } catch (err) {
    console.error('Error getting job:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

async function updateJob(req, res) {
  try {
    const { id } = req.params;
    const { title, description, status } = req.body;

    const jobRes = await query('SELECT id, company_id FROM jobs WHERE id = $1', [id]);
    if (jobRes.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found' });
    }

    const job = jobRes.rows[0];
    if (job.company_id !== req.user.company_id) {
      return res.status(403).json({ error: 'Forbidden: Cannot edit jobs belonging to another company' });
    }

    if (status && !['open', 'closed'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status. Allowed values: open, closed' });
    }

    const updatedRes = await query(
      `UPDATE jobs
       SET title = COALESCE($1, title),
           description = COALESCE($2, description),
           status = COALESCE($3, status)
       WHERE id = $4
       RETURNING id, company_id, title, description, status, created_by, created_at`,
      [title ? title.trim() : null, description ? description.trim() : null, status || null, id]
    );

    return res.status(200).json(updatedRes.rows[0]);
  } catch (err) {
    console.error('Error updating job:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

async function deleteJob(req, res) {
  try {
    const { id } = req.params;

    const jobRes = await query('SELECT id, company_id FROM jobs WHERE id = $1', [id]);
    if (jobRes.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found' });
    }

    const job = jobRes.rows[0];
    if (job.company_id !== req.user.company_id) {
      return res.status(403).json({ error: 'Forbidden: Cannot delete jobs belonging to another company' });
    }

    await query('DELETE FROM jobs WHERE id = $1', [id]);
    return res.status(200).json({ message: 'Job deleted successfully' });
  } catch (err) {
    console.error('Error deleting job:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  createJob,
  listJobs,
  getJobById,
  updateJob,
  deleteJob
};

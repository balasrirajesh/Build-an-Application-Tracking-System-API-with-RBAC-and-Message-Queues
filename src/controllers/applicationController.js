const { pool, query } = require('../db');
const { isValidTransition } = require('../services/stateMachine');
const {
  enqueueApplicationReceived,
  enqueueNewApplicantNotification,
  enqueueStageUpdate
} = require('../services/queue');

async function applyToJob(req, res) {
  const { jobId } = req.params;
  const candidateId = req.user.id;
  const candidateEmail = req.user.email;
  const { resume_url } = req.body || {};

  try {
    const jobRes = await query(
      `SELECT j.id, j.title, j.status, j.created_by, u.email as recruiter_email
       FROM jobs j
       LEFT JOIN users u ON j.created_by = u.id
       WHERE j.id = $1`,
      [jobId]
    );

    if (jobRes.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found' });
    }

    const job = jobRes.rows[0];
    if (job.status !== 'open') {
      return res.status(400).json({ error: 'Cannot apply to a closed job' });
    }

    const existingApp = await query(
      'SELECT id FROM applications WHERE job_id = $1 AND candidate_id = $2',
      [jobId, candidateId]
    );
    if (existingApp.rows.length > 0) {
      return res.status(400).json({ error: 'You have already applied to this job' });
    }

    const client = await pool.connect();
    let createdApp;
    try {
      await client.query('BEGIN');

      const appRes = await client.query(
        `INSERT INTO applications (job_id, candidate_id, stage, resume_url)
         VALUES ($1, $2, 'Applied', $3)
         RETURNING id, job_id, candidate_id, stage, resume_url, created_at, updated_at`,
        [jobId, candidateId, resume_url || null]
      );
      createdApp = appRes.rows[0];

      await client.query(
        `INSERT INTO application_history (application_id, previous_stage, new_stage, changed_by)
         VALUES ($1, NULL, 'Applied', $2)`,
        [createdApp.id, candidateId]
      );

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    // Enqueue async tasks (non-blocking)
    enqueueApplicationReceived(candidateEmail, job.title);
    if (job.recruiter_email) {
      enqueueNewApplicantNotification(job.recruiter_email, job.title, candidateEmail);
    }

    return res.status(201).json(createdApp);
  } catch (err) {
    console.error('Error applying to job:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

async function updateApplicationStage(req, res) {
  const { applicationId } = req.params;
  const { stage: newStage } = req.body;
  const userId = req.user.id;
  const userCompanyId = req.user.company_id;

  if (!newStage || typeof newStage !== 'string') {
    return res.status(400).json({ error: 'Stage is required' });
  }

  try {
    const appRes = await query(
      `SELECT a.id, a.job_id, a.stage as current_stage, j.company_id, j.title as job_title, u.email as candidate_email
       FROM applications a
       JOIN jobs j ON a.job_id = j.id
       JOIN users u ON a.candidate_id = u.id
       WHERE a.id = $1`,
      [applicationId]
    );

    if (appRes.rows.length === 0) {
      return res.status(404).json({ error: 'Application not found' });
    }

    const app = appRes.rows[0];

    // Multi-tenant check: User must belong to the company that owns the job
    if (app.company_id !== userCompanyId) {
      return res.status(403).json({ error: 'Forbidden: Cannot manage applications for another company' });
    }

    // State machine check
    if (!isValidTransition(app.current_stage, newStage)) {
      return res.status(400).json({
        error: `Invalid stage transition from '${app.current_stage}' to '${newStage}'`
      });
    }

    const client = await pool.connect();
    let updatedApp;
    try {
      await client.query('BEGIN');

      const updateRes = await client.query(
        `UPDATE applications
         SET stage = $1, updated_at = CURRENT_TIMESTAMP
         WHERE id = $2
         RETURNING id, job_id, candidate_id, stage, resume_url, created_at, updated_at`,
        [newStage, applicationId]
      );
      updatedApp = updateRes.rows[0];

      await client.query(
        `INSERT INTO application_history (application_id, previous_stage, new_stage, changed_by)
         VALUES ($1, $2, $3, $4)`,
        [applicationId, app.current_stage, newStage, userId]
      );

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    // Enqueue async notification task (non-blocking)
    enqueueStageUpdate(app.candidate_email, newStage, app.job_title);

    return res.status(200).json(updatedApp);
  } catch (err) {
    console.error('Error updating application stage:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

async function getApplicationById(req, res) {
  const { applicationId } = req.params;
  const { id: userId, role: userRole, company_id: userCompanyId } = req.user;

  try {
    const appRes = await query(
      `SELECT a.id, a.job_id, a.candidate_id, a.stage, a.resume_url, a.created_at, a.updated_at,
              j.company_id, j.title as job_title, c.name as company_name,
              u.email as candidate_email
       FROM applications a
       JOIN jobs j ON a.job_id = j.id
       JOIN companies c ON j.company_id = c.id
       JOIN users u ON a.candidate_id = u.id
       WHERE a.id = $1`,
      [applicationId]
    );

    if (appRes.rows.length === 0) {
      return res.status(404).json({ error: 'Application not found' });
    }

    const app = appRes.rows[0];

    // Auth check: Candidate owner OR Company Staff
    const isOwner = app.candidate_id === userId;
    const isStaffInCompany = (userRole === 'recruiter' || userRole === 'hiring_manager') && app.company_id === userCompanyId;

    if (!isOwner && !isStaffInCompany) {
      return res.status(403).json({ error: 'Forbidden: Insufficient permissions to view this application' });
    }

    const historyRes = await query(
      `SELECT h.id, h.previous_stage, h.new_stage, h.changed_by, h.changed_at, u.email as changed_by_email
       FROM application_history h
       LEFT JOIN users u ON h.changed_by = u.id
       WHERE h.application_id = $1
       ORDER BY h.changed_at ASC`,
      [applicationId]
    );

    return res.status(200).json({
      ...app,
      history: historyRes.rows
    });
  } catch (err) {
    console.error('Error fetching application:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

async function getJobApplications(req, res) {
  const { jobId } = req.params;
  const { stage } = req.query;
  const { company_id: userCompanyId } = req.user;

  try {
    const jobRes = await query('SELECT id, company_id FROM jobs WHERE id = $1', [jobId]);
    if (jobRes.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found' });
    }

    const job = jobRes.rows[0];
    if (job.company_id !== userCompanyId) {
      return res.status(403).json({ error: 'Forbidden: Cannot view applications for another company' });
    }

    let sql = `
      SELECT a.id, a.job_id, a.candidate_id, a.stage, a.resume_url, a.created_at, a.updated_at,
             u.email as candidate_email
      FROM applications a
      JOIN users u ON a.candidate_id = u.id
      WHERE a.job_id = $1
    `;
    const params = [jobId];

    if (stage) {
      sql += ' AND a.stage = $2';
      params.push(stage);
    }

    sql += ' ORDER BY a.created_at DESC';

    const appsRes = await query(sql, params);
    return res.status(200).json(appsRes.rows);
  } catch (err) {
    console.error('Error fetching job applications:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

async function getCandidateApplications(req, res) {
  const candidateId = req.user.id;

  try {
    const result = await query(
      `SELECT a.id, a.job_id, a.stage, a.resume_url, a.created_at, a.updated_at,
              j.title as job_title, c.name as company_name
       FROM applications a
       JOIN jobs j ON a.job_id = j.id
       JOIN companies c ON j.company_id = c.id
       WHERE a.candidate_id = $1
       ORDER BY a.created_at DESC`,
      [candidateId]
    );

    return res.status(200).json(result.rows);
  } catch (err) {
    console.error('Error fetching candidate applications:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  applyToJob,
  updateApplicationStage,
  getApplicationById,
  getJobApplications,
  getCandidateApplications
};

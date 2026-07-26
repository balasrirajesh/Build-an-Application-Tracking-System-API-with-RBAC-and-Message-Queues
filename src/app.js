const express = require('express');
const cors = require('cors');

const authController = require('./controllers/authController');
const companyController = require('./controllers/companyController');
const jobController = require('./controllers/jobController');
const applicationController = require('./controllers/applicationController');
const { authenticateToken, requireRole } = require('./middleware/auth');

const app = express();

app.use(cors());
app.use(express.json());

// Healthcheck route
app.get('/health', (req, res) => res.json({ status: 'ok' }));

const router = express.Router();

// Auth Endpoints
router.post('/auth/register', authController.register);
router.post('/auth/login', authController.login);

// Company Endpoints
router.post('/companies', companyController.createCompany);
router.get('/companies', companyController.listCompanies);

// Job Endpoints
router.post('/jobs', authenticateToken, requireRole(['recruiter']), jobController.createJob);
router.get('/jobs', jobController.listJobs);
router.get('/jobs/:id', jobController.getJobById);
router.put('/jobs/:id', authenticateToken, requireRole(['recruiter']), jobController.updateJob);
router.delete('/jobs/:id', authenticateToken, requireRole(['recruiter']), jobController.deleteJob);

// Application Endpoints
router.post('/jobs/:jobId/applications', authenticateToken, requireRole(['candidate']), applicationController.applyToJob);
router.get('/jobs/:jobId/applications', authenticateToken, requireRole(['recruiter', 'hiring_manager']), applicationController.getJobApplications);

router.put('/applications/:applicationId/stage', authenticateToken, requireRole(['recruiter', 'hiring_manager']), applicationController.updateApplicationStage);
router.get('/applications/me', authenticateToken, requireRole(['candidate']), applicationController.getCandidateApplications);
router.get('/applications/:applicationId', authenticateToken, applicationController.getApplicationById);

// Mount router under /api as primary contract prefix
app.use('/api', router);
// Mount router under root / for direct path convenience
app.use('/', router);

module.exports = app;

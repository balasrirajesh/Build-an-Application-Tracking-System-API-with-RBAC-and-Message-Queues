const request = require('supertest');
const app = require('../src/app');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../src/middleware/auth');

jest.mock('../src/services/queue', () => ({
  enqueueApplicationReceived: jest.fn().mockResolvedValue(true),
  enqueueNewApplicantNotification: jest.fn().mockResolvedValue(true),
  enqueueStageUpdate: jest.fn().mockResolvedValue(true)
}));

describe('ATS API Endpoints (Unit / Mocked DB Flow)', () => {
  describe('Healthcheck', () => {
    test('GET /health returns 200 OK', async () => {
      const res = await request(app).get('/health');
      expect(res.statusCode).toBe(200);
      expect(res.body.status).toBe('ok');
    });
  });

  describe('RBAC Route Protection', () => {
    test('POST /api/jobs without token returns 401 Unauthorized', async () => {
      const res = await request(app)
        .post('/api/jobs')
        .send({ title: 'Software Engineer', description: 'Coding' });
      expect(res.statusCode).toBe(401);
    });

    test('POST /api/jobs with Candidate token returns 403 Forbidden', async () => {
      const candidateToken = jwt.sign({ id: 'cand-1', role: 'candidate' }, JWT_SECRET);
      const res = await request(app)
        .post('/api/jobs')
        .set('Authorization', `Bearer ${candidateToken}`)
        .send({ title: 'Software Engineer', description: 'Coding' });
      expect(res.statusCode).toBe(403);
    });

    test('POST /api/jobs/:jobId/applications with Recruiter token returns 403 Forbidden', async () => {
      const recruiterToken = jwt.sign({ id: 'rec-1', role: 'recruiter', company_id: 'comp-1' }, JWT_SECRET);
      const res = await request(app)
        .post('/api/jobs/job-123/applications')
        .set('Authorization', `Bearer ${recruiterToken}`)
        .send({ resume_url: 'https://example.com/resume.pdf' });
      expect(res.statusCode).toBe(403);
    });

    test('PUT /api/applications/:appId/stage with Candidate token returns 403 Forbidden', async () => {
      const candidateToken = jwt.sign({ id: 'cand-1', role: 'candidate' }, JWT_SECRET);
      const res = await request(app)
        .put('/api/applications/app-123/stage')
        .set('Authorization', `Bearer ${candidateToken}`)
        .send({ stage: 'Screening' });
      expect(res.statusCode).toBe(403);
    });
  });
});

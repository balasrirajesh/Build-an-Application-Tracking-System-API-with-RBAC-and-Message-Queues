# Application Tracking System (ATS) API with RBAC & Message Queues

A production-grade, multi-tenant Job Application Tracking System (ATS) backend API featuring **Role-Based Access Control (RBAC)**, a strict **State Machine** for application stage transitions, transactional audit logging, and asynchronous background worker processing with **Redis** and **BullMQ**.

---

## Architecture Overview

```
                          +------------------------+
                          |   API Client / Postman  |
                          +-----------+------------+
                                      | HTTP
                                      v
                        +-------------+--------------+
                        |     Express REST API       |
                        +-------------+--------------+
                                      |
         +----------------------------+----------------------------+
         |                                                         |
         v                                                         v
+------------------+                                    +--------------------+
|  RBAC Middleware |                                    | State Machine      |
|  & JWT Validation|                                    | Service Validation |
+--------+---------+                                    +----------+---------+
         |                                                         |
         +----------------------------+----------------------------+
                                      |
                                      v
                        +-------------+--------------+
                        |  PostgreSQL DB Transaction |
                        | (Applications + Audit Log) |
                        +-------------+--------------+
                                      |
                                      v
                        +-------------+--------------+
                        | Redis Queue (BullMQ)       |
                        +-------------+--------------+
                                      |
                                      v
                        +-------------+--------------+
                        |  Background Worker Daemon  |
                        +-------------+--------------+
                                      |
                                      v
                        +-------------+--------------+
                        |    mock_emails.log         |
                        +----------------------------+
```

### Core Architecture Pillars

1. **State Machine Workflow Management**:
   - Enforces valid application stage progressions: `Applied` -> `Screening` -> `Interview` -> `Offer` -> `Hired`.
   - Global rejection: Any non-terminal stage can transition to `Rejected`.
   - Terminal states: `Hired` and `Rejected` do not allow further transitions.
   - Any invalid transition (e.g., `Applied` -> `Offer` or backward moves) returns `400 Bad Request` and aborts DB operations.

2. **Role-Based Access Control (RBAC) & Multi-Tenancy**:
   - Roles: `candidate`, `recruiter`, `hiring_manager`.
   - `candidate`: Can view open jobs, submit job applications, and view their own applications.
   - `recruiter`: Belongs to a company. Can create, edit, delete jobs for their company, manage stage transitions for candidates applying to their company's jobs, and list job applications.
   - `hiring_manager`: Belongs to a company. Can review applications and perform stage transitions for their company's jobs.

3. **Database & Audit Trail (ApplicationHistory)**:
   - All stage updates execute within PostgreSQL database transactions (`BEGIN` -> `UPDATE applications` -> `INSERT application_history` -> `COMMIT`).
   - Ensures data consistency so application stages and historical audit records never drift.

4. **Asynchronous Background Processing**:
   - Defer heavy/slow tasks (sending emails) to a background worker process using BullMQ and Redis.
   - HTTP API handlers enqueue tasks in `< 100ms` and return immediately.
   - Background worker processes tasks asynchronously and appends structured JSON logs to `mock_emails.log` at the project root.

---

## Infrastructure & Setup

### Requirements
- Docker & Docker Compose
- Node.js 20+ (for local development without Docker)

### Quick Start with Docker Compose

Run the entire system (Database, Redis Queue, API Server, and Background Worker) with a single command:

```bash
docker-compose up -d --build
```

Services will launch:
- `db`: PostgreSQL database on port `5432`
- `queue`: Redis message broker on port `6379`
- `api`: Express HTTP API server on port `3000`
- `worker`: Background job worker process

To view logs:
```bash
docker-compose logs -f api worker
```

To stop services:
```bash
docker-compose down -v
```

---

## Environment Configuration

Copy `.env.example` to `.env`:

```env
# Database Configuration
DB_HOST=db
DB_PORT=5432
DB_USER=ats_user
DB_PASSWORD=securepassword
DB_NAME=ats_db

# Queue Configuration
QUEUE_URL=redis://queue:6379

# Security
JWT_SECRET=super_secret_jwt_key

# Application Port
PORT=3000
```

---

## API Endpoints Reference

### Authentication
- `POST /api/auth/register`: Register user (`email`, `password`, `role`: `candidate`|`recruiter`|`hiring_manager`, optional `company_id`).
- `POST /api/auth/login`: Authenticate and receive JWT token (`email`, `password`).

### Companies
- `POST /api/companies`: Create a company (`name`).
- `GET /api/companies`: List all companies.

### Jobs
- `POST /api/jobs` *(Recruiter)*: Create a job for recruiter's company (`title`, `description`, `status`).
- `GET /api/jobs`: List all jobs.
- `GET /api/jobs/:id`: Fetch job details by ID.
- `PUT /api/jobs/:id` *(Recruiter)*: Update job (scoped to recruiter's company).
- `DELETE /api/jobs/:id` *(Recruiter)*: Delete job (scoped to recruiter's company).

### Applications
- `POST /api/jobs/:jobId/applications` *(Candidate)*: Apply to an open job. Enqueues background notification task.
- `PUT /api/applications/:applicationId/stage` *(Recruiter / Hiring Manager)*: Transition application stage (validates state machine, runs DB transaction, enqueues stage update notification).
- `GET /api/applications/me` *(Candidate)*: List candidate's submitted applications.
- `GET /api/applications/:applicationId`: Get application details & full stage history (Accessible by applicant or company staff).
- `GET /api/jobs/:jobId/applications?stage=[stage]` *(Recruiter / Hiring Manager)*: List applications for a job, optionally filtered by stage.

---

## Testing

Run unit & integration tests locally:

```bash
npm install
npm test
```

Tests cover:
- State Machine valid, invalid, global rejection, and terminal stage transitions (`tests/stateMachine.test.js`).
- RBAC authentication and role authorization checks (`tests/rbac.test.js`).
- API endpoint integration flow (`tests/api.test.js`).

---

## Background Worker & Mock Email Log Verification

When applications are submitted or stages updated, worker logs single-line JSON entries to `mock_emails.log`:

```json
{"timestamp":"2026-07-25T14:10:00.000Z","to":"candidate@example.com","subject":"Application Received: Software Engineer","body":"Thank you for applying for the position of Software Engineer. We have received your application."}
{"timestamp":"2026-07-25T14:12:00.000Z","to":"candidate@example.com","subject":"Application Stage Update: Software Engineer","body":"Your application stage for Software Engineer has been updated to: Screening."}
```

---

## Design Tradeoffs & Technical Decisions

1. **Transactional Integrity over Dual-Write Risk**:
   Stage transitions use database transactions for `applications` and `application_history`. The background queue insertion occurs immediately *after* the database transaction commits, preventing "ghost" notifications for rolled-back DB transactions.

2. **BullMQ & Redis Message Queue**:
   BullMQ provides built-in exponential backoff retries, atomic job processing, and worker concurrency out of the box, ensuring resilient notification handling without stalling synchronous API threads.

3. **Multi-Tenancy Enforcement at Controller Layer**:
   Rather than relying solely on user roles, endpoints verify `req.user.company_id === job.company_id` to prevent cross-company data leakage or unauthorized modifications.

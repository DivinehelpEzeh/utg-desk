# UTG Desk

**A Web-Based Student Complaint Management and Appointment Scheduling System using MERN**

An original academic prototype for Internet and Web Programming II at UTG. Students can submit complaints and find out whether a visit is necessary before spending time and money travelling to campus. Offices review complaints, communicate requirements and publish appointment availability. This is not an official UTG service; all seeded offices, locations and records are demonstration data.

## Run locally

Requirements: Node.js 20+, npm, MongoDB Atlas database and a separate database user. Copy the two `.env.example` files to `.env` within their respective folders. Never commit secrets.

1. Backend: `cd backend && npm ci`. Set `MONGODB_URI`, `JWT_SECRET` (32+ random characters), `CLIENT_ORIGIN=http://localhost:5173` and optionally `DEMO_PASSWORD` (at least 10 characters).
2. Run `npm run seed` only against a new demonstration database. This creates fictional offices and demo accounts: student@example.test, officer@example.test, admin@example.test. Set ALLOW_DEMO_LOGINS=true for the fictional assessment accounts and a common local-only DEMO_PASSWORD, or separate DEMO_STUDENT_PASSWORD, DEMO_OFFICER_PASSWORD and DEMO_ADMIN_PASSWORD values. Never use real student records.
3. Run `npm run dev` to start the API on http://localhost:5000/api.
4. New terminal: `cd frontend && npm ci && npm run dev`. Default frontend URL http://localhost:5173.
5. Run `npm test` in backend and `npm run build` in frontend.

The sign-in screen also offers an explicitly labelled browser-only demo using local storage, independent of the real API. This is useful for UI review but **does not demonstrate the production MERN database connection**.

## Architecture and code organisation

React + Vite + Tailwind CSS → REST API (Express, Node.js, JWT) → Mongoose → MongoDB Atlas.

`frontend/src/api.js` contains API services; routes/pages and React guards are located in `frontend/src/main.jsx`; the styling is in `frontend/src/style.css`. Backend routes delegate to controllers in `backend/src/controllers`, services in `backend/src/services`, Mongoose models and middleware.

## Roles

- **Student**: register with any valid email, full name, 8-digit MAT number and password, sign in, submit and track complaints, update/delete new complaints, add information when requested, book and cancel appointments.
- **Officer**: request staff access with any valid email; an administrator must verify their identity and assign a department before sign-in. Review complaints in assigned office, update statuses and responses, create/edit/delete open availability, mark appointments attended.
- **Administrator**: view all offices' activity, manage departments (CRUD), manage slots, review complaints, approve/decline/revoke staff access requests.

Student registration accepts any valid email address and requires a full name, eight-digit MAT number and password. It signs the student in immediately; subsequent sign-ins use email and password. The database retains the student’s self-reported name and MAT number and links them to their complaints and bookings. Staff can see the name and MAT number on complaint lists and details, and search by either field. A separate staff request creates a pending officer account without a JWT; only an administrator can approve and assign a department. Administrators are provisioned out of band. JWT permissions and account status are checked on every protected request. The three pre-created fictional assessment accounts may be enabled with ALLOW_DEMO_LOGINS=true for the academic demonstration only. Offline demo accounts do not access the database.

## Data model

- User: name, email (unique), passwordHash, studentId, role, staff approval status and assigned department reference.
- Department: name (unique), description, location, categories, directBooking.
- Complaint: student and department references, title, category, description, status, timestamped logs.
- Slot: department reference, start, end, status, bookedBy user reference, optional complaint reference, purpose. Unique index on department + start and atomic compare-and-swap booking prevent two students taking the same slot. A cancelled booking returns its future slot to available; cancellation history is not retained in this MVP.

## API endpoint summary

Health, login, registration and staff-request are public; all other endpoints require a Bearer JWT.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/health | API health |
| POST | /api/auth/register | Register student and issue a session |
| POST | /api/auth/staff-request | Submit pending staff access request |
| GET | /api/staff | Admin lists staff requests |
| PATCH | /api/staff/:id | Admin approves, assigns office, declines or revokes |
| POST | /api/auth/login | Login |
| GET | /api/auth/me | Current profile |
| GET, POST | /api/departments | List offices; admin creates |
| GET, PATCH, DELETE | /api/departments/:id | Details; admin updates/deletes |
| GET, POST | /api/complaints | Scoped list; student submits |
| GET, PATCH, DELETE | /api/complaints/:id | Details, edit/respond, delete new complaints |
| GET, POST | /api/slots | Scoped appointments; staff create slots |
| GET, PATCH, DELETE | /api/slots/:id | Details, change or delete open slot; record attendance |
| POST | /api/slots/:id/book | Student books an available slot |
| POST | /api/slots/:id/cancel | Cancel future booking |

## Student identity and staff approval

Student names and MAT numbers are required and stored in their account. Since there is no email or university-record verification, these details are self-reported and should be checked against student records by authorized university staff before sensitive actions. No email service, OTP or external sender configuration is required. Staff requests accept any valid email address, but an administrator must independently confirm the applicant is a member of staff before assigning an office. Authentication requests are rate-limited, passwords are bcrypt-hashed, and complaints are linked to the authenticated account on the server rather than trusting student identity sent in a complaint form.

## Deployment

- **Netlify:** import this GitHub repo. The root netlify.toml sets base frontend, build npm run build, output dist and SPA fallback. The default production API is https://utg-desk-api.onrender.com/api; override VITE_API_URL if deploying to a different backend. No secret belongs in VITE_ variables.
- **Render:** create a free Node web service from the same repository, root directory backend, build command npm ci, start command npm start. Set MONGODB_URI and JWT_SECRET via Render's private environment configuration. Set CLIENT_ORIGIN to the exact Netlify website URL. Use the Render outbound addresses in Atlas network access settings as appropriate. Confirm /api/health works. For an initial fictional dataset on free Render, set SEED_DEMO=true and the three distinct DEMO_*_PASSWORD variables in Render, then deploy. This is restricted to database utgdesk, inserts only missing records, and must be disabled (SEED_DEMO=false) after the initial successful deploy. Never enable seeding against real university data.
- **Atlas:** use a dedicated database with a least-privilege database user, not production data. Keep the connection string private.
- The project is not submission-ready until it is deployed, seeded, tested end-to-end with the real API, and a PDF report has been prepared.

## Known limitations and future work

Manual slot creation is intentionally simple. Concurrent booking of one slot is atomic, but overlapping distinct new time slots are checked in the application layer rather than with a transaction. No university SSO or direct connection to the official student records system, file upload, SMS, QR pass, recurring schedules, cross-device browser demo sync or official UTG integration yet. Real API data persists only after MongoDB Atlas is configured. Gambia time (GMT) is used for appointment entry and display.

## Demonstration

Student submits a concern → officer reviews and requests a visit → student selects a matching available slot → officer records attendance and resolves the complaint → dashboards update. Sign in with different demo accounts in separate browser profiles after configuring the real API.

# VV Login

VV Login is a React login and signup app backed by an Express API and MongoDB. The frontend and backend are separate Bun workspaces and can be run or deployed independently.

## Project structure

```text
backend/
  models/       Mongoose user and session models
  routes/       Authentication, student and admin APIs
  server.ts     API server and MongoDB connection
frontend/
  src/          React pages and styles
  index.html    Vite entry point
  vite.config.ts
shared/
  types.ts      API request and response types
```

## Requirements

- Bun
- MongoDB Atlas database (or another MongoDB deployment)
- SMTP provider credentials (needed only for email password recovery)

## Local development

1. Install dependencies from the project root:

   ```sh
   bun install
   ```

2. Create a `.env` file at the project root:

   ```env
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>/<database>
   PORT=3001
   JWT_SECRET=<a-random-secret-at-least-32-bytes>
   FRONTEND_ORIGIN=http://localhost:5173
   ADMIN_EMAIL=admin@your-college.edu
   ADMIN_SETUP_KEY=<a-random-secret-at-least-32-bytes>
   SMTP_URL=smtps://<username>:<password>@smtp.example.com:465
   MAIL_FROM="VV Campus <noreply@your-college.edu>"
   ```

   Generate a secret locally with Bun:

   ```sh
   bun -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

   Copy the generated value into `JWT_SECRET`. Keep it private and use a different secret in production.
   Generate a separate value for `ADMIN_SETUP_KEY`. Configure `SMTP_URL` and `MAIL_FROM` with your email provider to enable password reset links.

3. Start the API and frontend in separate terminals from the project root:

   ```sh
   bun start
   ```

   ```sh
   bun run dev:frontend
   ```

   For backend auto-reload during development, use `bun run dev:backend` instead of `bun start`.

4. Open the Vite URL shown in the frontend terminal (normally `http://localhost:5173`). Vite proxies `/api` requests to `http://localhost:3001`.

5. To set up the first administrator, create an account using the configured `ADMIN_EMAIL`, sign in, open `/admin/setup`, and enter `ADMIN_SETUP_KEY`. This is a one-time action. Admins can then create and manage student accounts, attendance, results, schedules, and announcements.

### Local URLs

- Frontend (React): [http://localhost:5173](http://localhost:5173)
- Backend (Express API): [http://localhost:3001](http://localhost:3001)

The backend is API-only and does not serve the React frontend. `GET /` returns an API status message; open the Vite URL to use the website. API routes are under `/api`, such as `POST /api/login` and `POST /api/signup`.

## Build and type-check

```sh
bun run build
bun run typecheck:backend
bun run typecheck:frontend
```

## Separate deployments

Build and host the frontend with a static hosting provider. Set `VITE_API_URL` in the frontend build environment to the public base URL of the backend API, for example `https://api.example.com`. The frontend calls API routes under `/api`.

Run the backend with `bun run start:backend` and configure `MONGODB_URI`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_SETUP_KEY`, `SMTP_URL`, `MAIL_FROM`, and `PORT`. Set `FRONTEND_ORIGIN` to the exact deployed frontend origin (for example `https://app.example.com`) so the API allows browser requests from that frontend and password-reset links return to the correct site. Do not include a trailing slash. The API does not serve the React frontend.

## Features

- Signup and login with server-side password hashing
- JWT bearer authentication with seven-day expiry and MongoDB-backed revocation for logout
- Dashboard profile menu, logout, and account deletion
- Profile editing, optional phone number, and profile image upload
- Password changes
- Secure email password resets with expiring, single-use tokens
- Student profiles with USN, branch, and semester details
- Admin-managed accounts, attendance, results, timetable, and announcements
- Responsive student and administrator dashboards

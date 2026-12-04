# VV Login

VV Login is a React login and signup app backed by an Express API and MongoDB. The frontend and backend are separate Bun workspaces and can be run or deployed independently.

## Project structure

```text
backend/
  models/       Mongoose user and session models
  routes/       Express authentication and profile API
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

## Local development

1. Install dependencies from the project root:

   ```sh
   bun install
   ```

2. Create a `.env` file at the project root:

   ```env
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>/<database>
   PORT=3000
   ```

3. Start the API and frontend in separate terminals from the project root:

   ```sh
   bun run dev:backend
   ```

   ```sh
   bun run dev:frontend
   ```

4. Open the Vite URL shown in the frontend terminal (normally `http://localhost:5173`). Vite proxies `/api` requests to `http://localhost:3000`.

### Local URLs

- Frontend (React): [http://localhost:5173](http://localhost:5173)
- Backend (Express API): [http://localhost:3000](http://localhost:3000)

The backend is API-only and does not display a web page. Its routes are under `/api`, such as `POST /api/login` and `POST /api/signup`.

## Build and type-check

```sh
bun run build
bun run typecheck:backend
bun run typecheck:frontend
```

## Separate deployments

Build and host the frontend with a static hosting provider. Set `VITE_API_URL` in the frontend build environment to the public base URL of the backend API, for example `https://api.example.com`. The frontend calls API routes under `/api`.

Run the backend with `bun run start:backend` and configure `MONGODB_URI` and `PORT`. Set `FRONTEND_ORIGIN` to the exact deployed frontend origin (for example `https://app.example.com`) so the API allows browser requests from that frontend. Do not include a trailing slash. The API does not serve the React frontend.

## Features

- Signup and login with server-side password hashing
- Session-backed authentication
- Dashboard profile menu, logout, and account deletion
- Profile editing, optional phone number, and profile image upload
- Password changes

<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# AutoTDS - Technical Data Sheet & Material Automation

Multi-user Technical Data Sheet (TDS) automation system with centralized Node.js backend, Firestore persistence, RBAC, Excel/PDF export, and AI-assisted import.

## Prerequisites

- **Node.js** (v18+ recommended)
- **npm** (comes with Node.js)

---

## Windows & Local Computer Setup (VS Code / Local Browser)

1. **Clone or Open Project Folder** in VS Code.
2. **Install Dependencies**:
   ```bash
   npm install
   ```
3. **Configure Environment Variables**:
   Copy `.env.example` to `.env.local`:
   ```bash
   copy .env.example .env.local
   ```
   *(Optional)* Add your `GEMINI_API_KEY` in `.env.local` for AI-assisted multi-sheet Excel mapping. (The app will automatically fall back to fast structural mapping if the key is omitted).
4. **Run in Development Mode**:
   ```bash
   npm run dev
   ```
   Open your browser at: **`http://localhost:3000`**

5. **Run on Local Network (LAN / Wi-Fi)**:
   ```bash
   npm run dev -- --host 0.0.0.0
   ```
   Access from other devices on your network at: **`http://<YOUR-PC-IP>:3000`**

---

## Production Build & Standalone Server

1. **Build the Application**:
   ```bash
   npm run build
   ```
2. **Start Production Server**:
   ```bash
   npm run start
   ```
   The server listens on `http://localhost:3000` and serves the static production build alongside the Express backend API.

## Firestore & Cloud Run Deployment

The Cloud Run configuration stores server-side users/RBAC, login settings, audit logs, the TDS workspace, version history, backups, recovery data, and master data in the configured Firestore database. Records are chunked so the current workspace can exceed Firestore's per-document size limit. Cloud Run uses its service identity; no service-account key is stored in the repository.

1. Install the Google Cloud CLI and authenticate locally:
   ```powershell
   gcloud auth login
   gcloud config set project gen-lang-client-0999040100
   gcloud auth application-default login
   ```
2. Set `FIRESTORE_PROJECT_ID` and `FIRESTORE_DATABASE_ID` in `.env.local` (copy `.env.example`). Migrate the existing local data once; the default login must be explicitly confirmed:
   ```powershell
   npm run migrate:firestore -- .\1234 --use-default-login
   ```
   The migration refuses to overwrite different Firestore records and verifies every migrated record.
3. Enable the deployment APIs and deploy the container in the Firestore region:
   ```powershell
   gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com --project gen-lang-client-0999040100
   gcloud run deploy autotds --source . --region asia-southeast1 --project gen-lang-client-0999040100 --port 8080 --memory 1Gi --timeout 3600 --max 1 --set-env-vars AUTOTDS_PERSISTENCE=firestore,FIRESTORE_PROJECT_ID=gen-lang-client-0999040100,FIRESTORE_DATABASE_ID=ai-studio-autotdstechnical-11ac8ddc-1ca2-4768-91ad-71af73b9d432
   ```
   Add `--allow-unauthenticated` only when the login page must be reachable publicly; app-level login and RBAC still protect application data.

The `1234` data directory, local environment files, and project export archive are excluded from the Cloud Run build context. Keep the Cloud Run service's maximum instance count at one: the server retains a request cache and serializes writes while Firestore remains the durable source of truth across restarts.


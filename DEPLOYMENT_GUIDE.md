# SwiftFleet Production Deployment Guide & Checklist

This guide covers deploying **SwiftFleet — Crowdsourced Delivery Workforce Platform** to production using the target cloud stack:

| Component | Provider | Root Directory |
| --- | --- | --- |
| Database | MongoDB Atlas | N/A (Managed Cluster) |
| Backend API & Socket.IO | Render | `backend` |
| Frontend Web App | Netlify (`netlify.toml`) or Vercel (`frontend/vercel.json`) | `frontend` |
| Private KYC Documents | Cloudinary | N/A |
| Transactional Email | Configurable SMTP Provider | N/A |

---

## Step 1 — Push Repository to GitHub
Never commit `.env`, private uploads, or `node_modules` (already excluded in `.gitignore`).
```bash
git init
git add .
git commit -m "Initial production-ready SwiftFleet platform"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

---

## Step 2 — MongoDB Atlas Setup
1. Sign in to [MongoDB Atlas](https://cloud.mongodb.com) and create a cluster (M0 free tier or higher).
2. Under **Database Access**, create a dedicated database user with `readWrite` privileges on `crowdsourced_delivery`.
3. Under **Network Access**, allow Render outbound connections (or `0.0.0.0/0` secured with strong credentials).
4. Copy the SRV connection string (`mongodb+srv://...`) for `MONGODB_URI`.
   - Note: Production strictly prohibits `USE_IN_MEMORY_DB=true` and will refuse to boot without a non-localhost `MONGODB_URI`.
   - Mongoose automatically ensures all unique and `2dsphere` geospatial indexes on startup.

---

## Step 3 — Cloudinary Setup (Private KYC Storage)
1. Sign in to [Cloudinary](https://cloudinary.com) and copy your **Cloud Name**, **API Key**, and **API Secret**.
2. Enter these in Render's Environment tab (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`).
3. Uploaded partner verification documents are stored as `type: 'authenticated'` assets under `swiftfleet/verification/<partnerId>`.

---

## Step 4 — SMTP Email Provider (Password Reset & Alerts)
1. Provision an SMTP provider (e.g., Resend SMTP, Brevo, SendGrid, AWS SES, or Postmark).
2. Configure `SMTP_HOST`, `SMTP_PORT` (`587` or `465`), `SMTP_SECURE` (`true` for `465`, `false` for `587`), `SMTP_USER`, `SMTP_PASS`, and `EMAIL_FROM` in Render.
   - Without SMTP configured, password reset requests are safely recorded in MongoDB without crashing, and raw tokens are never logged or returned in HTTP responses.

---

## Step 5 — Deploy Backend on Render
1. In [Render Dashboard](https://dashboard.render.com), click **New → Blueprint** (to use `render.yaml`) or **New → Web Service** connected to your GitHub repo.
2. Confirm settings:
   - **Root Directory**: `backend`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
3. Enter all secret environment variables securely inside Render's **Environment** settings:
   - `NODE_ENV=production`
   - `MONGODB_URI=<your-atlas-srv-uri>`
   - `JWT_SECRET=<64-char-random-secret>`
   - `JWT_REFRESH_SECRET=<distinct-64-char-random-secret>`
   - `CLIENT_URL=<your-vercel-url-after-step-6>`
   - Cloudinary & SMTP credentials
4. Deploy and verify `https://<your-render-service>.onrender.com/api/health` returns `HTTP 200` with `"database": "connected"`.
5. Provision your first production Administrator securely via Render's Shell tab (never publicly registered):
   ```bash
   ADMIN_EMAIL=ops@yourdomain.com ADMIN_PASSWORD='YourStrongPassword123!' ADMIN_NAME="Operations Admin" npm run create-admin
   ```

---

## Step 6 — Deploy Frontend on Vercel
1. In [Vercel Dashboard](https://vercel.com), click **Add New → Project** and import your GitHub repo.
2. Set **Root Directory** to `frontend`.
3. Framework Preset: **Vite** (`Build Command: npm run build`, `Output Directory: dist`).
   - `frontend/vercel.json` is already configured for SPA client-side route rewrites.
4. Set Environment Variables in Vercel:
   - `VITE_API_URL=https://<your-render-service>.onrender.com/api`
   - `VITE_GOOGLE_MAPS_API_KEY=` *(optional; OpenStreetMap/Leaflet works out of the box)*
5. Deploy and copy your live Vercel URL (`https://<your-app>.vercel.app`).
6. Return to Render → **Environment** → set `CLIENT_URL=https://<your-app>.vercel.app` and redeploy Render so strict production CORS and secure cookies align.

---

## Production Verification Checklist
- [ ] `GET https://<render-url>/api/health` returns `200` with `"database": "connected"`.
- [ ] Opening `https://<vercel-url>` loads Landing Page with zero console or CORS errors.
- [ ] Login / Register / Refresh Token / Logout work across HTTPS cookies & Bearer tokens.
- [ ] Socket.IO header badge shows **Live** (WebSocket connected to Render).
- [ ] Partner KYC upload writes to Cloudinary and cannot be accessed by unauthorized users.
- [ ] Admin provisioned via `npm run create-admin` can review KYC, manage orders, resolve disputes, and inspect analytics.

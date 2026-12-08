# SwiftFleet — Crowdsourced Delivery Workforce Platform

A complete, production-ready MERN full-stack crowdsourced delivery management platform connecting local businesses with nearby verified delivery partners. Developed for **Unified Mentor** with commercial logistics workflows inspired by Shadowfax and Dunzo.

---

## Key Capabilities

- **Three Dedicated Role Portals (RBAC)**:
  - **Delivery Partner**: KYC document verification upload, adult age eligibility (18+), online/offline shift toggle, real-time nearby delivery offers, atomic order acceptance/rejection, sequential delivery status updates, live GPS broadcasting, internal earnings ledger, and performance reports.
  - **Business / Logistics**: Create delivery orders with interactive map-pinned pickup & drop locations, automatic 2dsphere proximity matching or manual eligible partner selection, real-time courier tracking & ETA, order event audit history, pre-pickup cancellation, ratings, and dispute logging.
  - **Administrator**: Platform control center, protected KYC document review, partner approval/rejection with reasons, user/business account suspension & reactivation, global order inspection, dispute resolution, administrative audit logs, and live MongoDB analytics charts.
- **Core Engineering Integrity**:
  - **Geospatial Matching (`2dsphere`)**: MongoDB `$geoNear` proximity search with configurable search radius, offer timeout, and max retry cascade.
  - **Race-Condition-Safe Assignment**: Atomic conditional `findOneAndUpdate` locking prevents duplicate partner acceptance and conflicting active assignments.
  - **Strict Order State Machine**: `CREATED → SEARCHING_FOR_PARTNER → ASSIGNED → PICKED_UP → IN_TRANSIT → DELIVERED` (plus validated cancellation rules and permanent `OrderEvent` history).
  - **Idempotent Earnings Ledger**: Unique `orderId` constraint guarantees delivery payouts and ledger transactions are created strictly once per completed order.
  - **Real-Time Socket.IO**: Authenticated WebSocket events (`new_delivery_request`, `delivery_accepted`, `delivery_rejected`, `partner_location_updated`, `order_status_updated`, `delivery_completed`, `verification_updated`, `notification_received`) plus persisted MongoDB notifications.
  - **Security**: `bcryptjs` password hashing, JWT session management with revocation on logout/suspension, server-side role enforcement (zero public admin registration), Multer MIME/size validation, private verification document authorization, Helmet, CORS, and rate limiting.

---

## Project Structure

```text
├── backend/
│   ├── config/          # Env loader, MongoDB Atlas/dev connection, Cloudinary/private upload config
│   ├── controllers/     # Auth, Partner, Business, Order, Earnings, Notification, Admin controllers
│   ├── middleware/      # JWT auth, RBAC, Multer upload filter, validation, rate limiter, error handler
│   ├── models/          # 12 Mongoose schemas (User, Partner, Business, Order, PartnerLocation, Earnings, Transaction, Notification, Dispute, Review, OrderEvent, AuditLog)
│   ├── routes/          # Modular REST API routers
│   ├── scripts/         # Database seeder & secure CLI admin provisioning
│   ├── services/        # Geospatial matching, idempotent earnings, notifications, order events
│   ├── sockets/         # Authenticated Socket.IO real-time hub & live GPS tracking
│   ├── tests/           # Automated end-to-end API & Socket.IO integration tests
│   ├── utils/           # Geo Haversine/ETA/pricing, lifecycle constants, age eligibility, AppError
│   ├── app.js
│   └── server.js
├── frontend/
│   ├── src/
│   │   ├── components/  # DeliveryMap (Leaflet/OSM), NotificationBell, StatCard, StatusBadge, Modal, Skeletons
│   │   ├── context/     # AuthContext, NotificationContext (Socket.IO)
│   │   ├── layouts/     # Role-adaptive dark navy DashboardLayout
│   │   ├── pages/       # LandingPage, Auth, Partner (7 pages), Business (5 pages), Admin (7 pages)
│   │   ├── routes/      # ProtectedRoute RBAC guard
│   │   ├── services/    # Axios API client & Socket.IO client
│   │   └── utils/       # Currency/date formatters, geocoding, status metadata
│   └── vercel.json
├── render.yaml
└── package.json
```

---

## Local Setup & Running

### Prerequisites
- Node.js 18+ (tested on Node 24)
- MongoDB Atlas URI (or local MongoDB) — **or** use the built-in development in-memory MongoDB runner (`npm run dev:memory`) for instant local evaluation!

### 1. Install Dependencies
```bash
npm install
npm run install:all
```

### 2. Configure Environment Variables
Copy the example templates and configure your credentials:
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

**Backend (`backend/.env`)**:
| Variable | Description |
| --- | --- |
| `PORT` | Backend server port (default `5001`) |
| `NODE_ENV` | `development` or `production` |
| `MONGODB_URI` | MongoDB Atlas connection string |
| `JWT_SECRET` | Strong random secret (required in production) |
| `CLIENT_URL` | Frontend origin(s), e.g. `http://localhost:5173` or Vercel URL |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name (optional in local dev; falls back to authenticated private storage) |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |
| `GOOGLE_MAPS_API_KEY` | Optional Google Maps key |

**Frontend (`frontend/.env`)**:
| Variable | Description |
| --- | --- |
| `VITE_API_URL` | Backend API base URL (e.g. `http://localhost:5001/api`) |
| `VITE_GOOGLE_MAPS_API_KEY` | Optional Google Maps JS key (uses interactive OpenStreetMap/Leaflet out of the box) |

### 3. Seed Development Data (with MongoDB Atlas / Local MongoDB)
```bash
npm run seed
```
To provision a production administrator account securely (no public admin signup):
```bash
ADMIN_EMAIL=ops@yourcompany.com ADMIN_PASSWORD=StrongPassword123! ADMIN_NAME="Operations Admin" npm run create-admin --prefix backend
```

### 4. Start the Application
- **With your configured `MONGODB_URI`**:
  ```bash
  npm run dev
  ```
- **Instant Local Demo Mode** (runs an automatic development in-memory MongoDB engine with seeded accounts):
  ```bash
  npm run dev:memory
  ```
Open `http://localhost:5173` in your browser.

---

## Development Seed Test Credentials

*(Development / Demo accounts created by `seed.js` or `dev:memory` — do NOT use in production)*

| Role | Email | Password | Notes |
| --- | --- | --- | --- |
| **Administrator** | `admin@swiftfleet.dev` | `Admin@1234` | Full control panel, KYC review, analytics |
| **Business** | `freshmart@swiftfleet.dev` | `Business@1234` | FreshMart Express Hub (Indiranagar) |
| **Business** | `mediquick@swiftfleet.dev` | `Business@1234` | MediQuick Pharmacy (has active `IN_TRANSIT` order) |
| **Partner (Online)** | `arjun.partner@swiftfleet.dev` | `Partner@1234` | Verified, online & available in Indiranagar |
| **Partner (Online)** | `priya.partner@swiftfleet.dev` | `Partner@1234` | Verified, online & available in Koramangala |
| **Partner (Active Order)** | `rohan.partner@swiftfleet.dev` | `Partner@1234` | Currently on active delivery `ORD-2026-DEV201` |
| **Partner (Pending KYC)** | `vikram.pending@swiftfleet.dev` | `Partner@1234` | Uploaded sample ID awaiting Admin approval |

---

## Testing & Verification

Run the complete automated backend (30 integration tests) and frontend (7 Vitest + React Testing Library tests) suites:

```bash
npm run test:all
```

Or run individually:
```bash
npm test              # Backend auth, workflow, admin/realtime, and API tests
npm run test:frontend # Frontend component & route guard tests (Vitest)
```

Verify the production frontend bundle builds cleanly:
```bash
npm run build
```

For full cloud production deployment instructions (MongoDB Atlas, Cloudinary, SMTP, Render, and Vercel), see [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md).

---

## Production Deployment Guide

### 1. Database — MongoDB Atlas
1. Create a free M0 or dedicated cluster on [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user with read/write permissions and whitelist Render's outbound IPs (or `0.0.0.0/0` with strong credentials).
3. Copy the SRV connection string into `MONGODB_URI`. Mongoose automatically creates all required `2dsphere` and unique indexes on startup.

### 2. Backend — Render
1. Connect this Git repository to [Render](https://render.com) (using `render.yaml` or a new Web Service with Root Directory `backend`).
2. Build Command: `npm install`, Start Command: `npm start`.
3. Health Check Path: `/api/health`.
4. Set environment variables (`NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL=https://your-app.vercel.app`, Cloudinary credentials).
5. Provision your production administrator via Render Shell:
   ```bash
   ADMIN_EMAIL=admin@yourdomain.com ADMIN_PASSWORD=YourStrongPassword! npm run create-admin
   ```

### 3. Frontend — Vercel
1. Import the repository into [Vercel](https://vercel.com) with Root Directory set to `frontend`.
2. Framework Preset: **Vite** (`npm run build`, output directory `dist`). `frontend/vercel.json` handles SPA client-side routing rewrites automatically.
3. Add Environment Variable: `VITE_API_URL=https://your-render-service.onrender.com/api`.
4. Deploy and update Render's `CLIENT_URL` to match your live Vercel domain.

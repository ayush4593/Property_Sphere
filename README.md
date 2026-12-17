# PropertySphere (Project 13) — Local Edition (No Docker Required)

A complete, ready-to-run **Property Listings, Rental Lifecycle & Facility Management Platform** with attractive Login, Create Account, Logout, Dashboard Analytics, Properties Search, Inquiries & Visits, Applications & Conflict-Free Leases, Sandbox Rent Payments, Maintenance Tickets, Documents Vault, and Audit Logs.

## Prerequisites
- **Node.js 18+** (Zero external npm packages required — uses Node built-in `http`, `fs`, `path`, `crypto`!)
- *(Optional)* Python 3.10+ for `python-analytics/` FastAPI service.

## How to Run (No Docker Needed)
1. Unzip `PropertySphere.zip`
2. Open a terminal inside the `PropertySphere` folder
3. Run:
   ```bash
   npm start
   ```
   *(or `node backend/server.js`)*
4. Open your browser at:
   **http://localhost:5000**

## Demo Login Accounts
| Role | Email | Password |
|------|-------|----------|
| Owner | `owner@propertysphere.in` | `Owner@123` |
| Tenant | `tenant@propertysphere.in` | `Tenant@123` |
| Broker | `broker@propertysphere.in` | `Broker@123` |
| Facility Manager | `facility@propertysphere.in` | `Facility@123` |
| Admin | `admin@propertysphere.in` | `Admin@123` |

You can also click **Create Account** to register your own account with any role!

## Project Structure
- `backend/server.js` — REST API server, scrypt password hashing, JWT signing/revocation, RBAC & overlap checks, JSON persistent DB (`backend/data/db.json`)
- `frontend/index.html`, `styles.css`, `app.js` — Responsive modern UI with all working modules
- `python-analytics/main.py` — Optional FastAPI analytics & Haversine geospatial distance service
- `.env.example` — Environment variable template

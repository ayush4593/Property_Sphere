const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'propertysphere-dev-secret-2026';
const DB_PATH = path.join(__dirname, 'data', 'db.json');
const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');

// ---------- Password Hashing (built-in scrypt) ----------
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(derived, 'hex'));
}

// ---------- Token Signing (HMAC SHA-256 JWT-style) ----------
function base64url(input) {
  return Buffer.from(input).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function signToken(payload) {
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24;
  const body = base64url(JSON.stringify({ ...payload, exp }));
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64')
    .replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${header}.${body}.${sig}`;
}

function verifyToken(token, revokedSet) {
  if (!token || revokedSet.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64')
    .replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  if (sig !== expected) return null;
  try {
    const payload = JSON.parse(Buffer.from(body.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

// ---------- Persistent JSON DB ----------
function seedDb() {
  const data = {
    users: [
      { id: 'u1', name: 'Aarav Sharma', email: 'owner@propertysphere.in', password: hashPassword('Owner@123'), role: 'owner', phone: '+91 98100 11223', createdAt: '2026-01-10T10:00:00Z' },
      { id: 'u2', name: 'Priya Verma', email: 'broker@propertysphere.in', password: hashPassword('Broker@123'), role: 'broker', phone: '+91 98100 22334', createdAt: '2026-01-12T10:00:00Z' },
      { id: 'u3', name: 'Rohan Mehta', email: 'tenant@propertysphere.in', password: hashPassword('Tenant@123'), role: 'tenant', phone: '+91 98100 33445', createdAt: '2026-01-15T10:00:00Z' },
      { id: 'u4', name: 'Vikram Singh', email: 'facility@propertysphere.in', password: hashPassword('Facility@123'), role: 'facility_manager', phone: '+91 98100 44556', createdAt: '2026-01-18T10:00:00Z' },
      { id: 'u5', name: 'Ananya Nair', email: 'admin@propertysphere.in', password: hashPassword('Admin@123'), role: 'admin', phone: '+91 98100 55667', createdAt: '2026-01-05T10:00:00Z' }
    ],
    properties: [
      {
        id: 'p1', title: 'Emerald Heights 3BHK', city: 'Noida', locality: 'Sector 62', type: 'Apartment',
        bhk: 3, areaSqFt: 1650, rent: 38000, deposit: 76000, status: 'available',
        ownerId: 'u1', lat: 28.6279, lng: 77.3649,
        image: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=900&q=80',
        amenities: ['Parking', 'Gym', 'Power Backup', 'Lift', '24x7 Security'],
        description: 'Spacious corner 3BHK apartment with balcony overlooking central park, modular kitchen, and metro connectivity.'
      },
      {
        id: 'p2', title: 'Skyline Residency Studio', city: 'Gurugram', locality: 'DLF Phase 4', type: 'Studio',
        bhk: 1, areaSqFt: 620, rent: 24000, deposit: 48000, status: 'leased',
        ownerId: 'u1', lat: 28.4675, lng: 77.0816,
        image: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=900&q=80',
        amenities: ['Wi-Fi', 'Furnished', 'AC', 'Security'],
        description: 'Modern fully-furnished studio close to CyberHub and Galleria Market, ideal for working professionals.'
      },
      {
        id: 'p3', title: 'Palm Grove Villa', city: 'Bengaluru', locality: 'Indiranagar', type: 'Villa',
        bhk: 4, areaSqFt: 2800, rent: 95000, deposit: 190000, status: 'available',
        ownerId: 'u1', lat: 12.9784, lng: 77.6408,
        image: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=900&q=80',
        amenities: ['Private Garden', 'Covered Parking', 'Solar', 'Clubhouse'],
        description: 'Gated community luxury villa with private lawn, home office space, and rain-water harvesting.'
      },
      {
        id: 'p4', title: 'Harbour View 2BHK', city: 'Mumbai', locality: 'Powai', type: 'Apartment',
        bhk: 2, areaSqFt: 1120, rent: 62000, deposit: 150000, status: 'available',
        ownerId: 'u1', lat: 19.1176, lng: 72.9060,
        image: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=900&q=80',
        amenities: ['Lake View', 'Swimming Pool', 'Gym', 'Intercom'],
        description: 'High-floor 2BHK with serene lake view, Italian marble flooring, and easy access to business parks.'
      },
      {
        id: 'p5', title: 'Greenfield Tech Loft', city: 'Pune', locality: 'Hinjewadi', type: 'Apartment',
        bhk: 2, areaSqFt: 1080, rent: 28500, deposit: 60000, status: 'available',
        ownerId: 'u1', lat: 18.5913, lng: 73.7389,
        image: 'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=900&q=80',
        amenities: ['Co-working Space', 'EV Charging', 'Lift', 'Security'],
        description: 'Bright contemporary 2BHK minutes from IT parks with dedicated work-from-home nook.'
      },
      {
        id: 'p6', title: 'Heritage Courtyard Flat', city: 'Hyderabad', locality: 'Jubilee Hills', type: 'Apartment',
        bhk: 3, areaSqFt: 1850, rent: 52000, deposit: 104000, status: 'available',
        ownerId: 'u1', lat: 17.4319, lng: 78.4071,
        image: 'https://images.unsplash.com/photo-1493809842364-78817add7ffb?auto=format&fit=crop&w=900&q=80',
        amenities: ['Parking', 'Power Backup', 'Garden', 'Pet Friendly'],
        description: 'Sunlit 3BHK in a quiet tree-lined lane with spacious balconies and premium fittings.'
      }
    ],
    inquiries: [
      { id: 'inq1', propertyId: 'p1', userId: 'u3', name: 'Rohan Mehta', message: 'Interested in a weekend visit for the 3BHK.', status: 'open', createdAt: '2026-12-01T11:30:00Z' }
    ],
    visits: [
      { id: 'v1', propertyId: 'p1', userId: 'u3', visitorName: 'Rohan Mehta', date: '2026-12-20', time: '11:00', status: 'scheduled', createdAt: '2026-12-02T09:00:00Z' }
    ],
    applications: [
      { id: 'app1', propertyId: 'p4', userId: 'u3', applicantName: 'Rohan Mehta', monthlyIncome: 185000, moveInDate: '2027-01-01', status: 'pending', createdAt: '2026-12-05T14:20:00Z' }
    ],
    leases: [
      { id: 'l1', propertyId: 'p2', tenantId: 'u3', tenantName: 'Rohan Mehta', startDate: '2026-06-01', endDate: '2027-05-31', monthlyRent: 24000, deposit: 48000, status: 'active', eSigned: true, createdAt: '2026-05-25T10:00:00Z' }
    ],
    payments: [
      { id: 'pay1', leaseId: 'l1', propertyId: 'p2', tenantName: 'Rohan Mehta', amount: 24000, month: '2026-12', method: 'UPI Sandbox', txnId: 'TXN-PS-884120', status: 'paid', paidAt: '2026-12-03T12:15:00Z' }
    ],
    maintenance: [
      { id: 'm1', propertyId: 'p2', title: 'AC Cooling Low', category: 'HVAC', priority: 'medium', description: 'Living room split AC needs gas refill check.', reportedBy: 'Rohan Mehta', status: 'in_progress', createdAt: '2026-12-10T08:45:00Z' },
      { id: 'm2', propertyId: 'p1', title: 'Kitchen Tap Minor Leak', category: 'Plumbing', priority: 'low', description: 'Slow drip from sink mixer valve.', reportedBy: 'Aarav Sharma', status: 'open', createdAt: '2026-12-12T16:00:00Z' }
    ],
    documents: [
      { id: 'd1', propertyId: 'p2', title: 'Lease Agreement - Skyline Studio (2026-27)', category: 'Lease', ownerRole: 'tenant', uploadedBy: 'Ananya Nair', fileSize: '420 KB', createdAt: '2026-05-26T10:00:00Z' },
      { id: 'd2', propertyId: 'p1', title: 'Property Ownership Deed - Emerald Heights', category: 'Ownership', ownerRole: 'owner', uploadedBy: 'Aarav Sharma', fileSize: '1.2 MB', createdAt: '2026-02-14T10:00:00Z' }
    ],
    auditLogs: [
      { id: 'log1', action: 'SYSTEM_SEED', actor: 'System', detail: 'PropertySphere initial dataset loaded (no Docker mode).', time: '2026-12-18T02:00:00Z' }
    ]
  };
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
  return data;
}

function readDb() {
  if (!fs.existsSync(DB_PATH)) return seedDb();
  try {
    return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  } catch {
    return seedDb();
  }
}

function writeDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

function addAudit(db, action, actor, detail) {
  db.auditLogs.unshift({
    id: 'log-' + crypto.randomUUID().slice(0, 8),
    action,
    actor,
    detail,
    time: new Date().toISOString()
  });
  db.auditLogs = db.auditLogs.slice(0, 60);
}

const revokedTokens = new Set();

// ---------- HTTP Helpers ----------
function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS'
  });
  res.end(JSON.stringify(data));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => { raw += chunk; if (raw.length > 2e6) req.destroy(); });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); }
      catch { reject(new Error('Invalid JSON body')); }
    });
  });
}

function getAuthUser(req) {
  const auth = req.headers['authorization'] || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7);
  return verifyToken(token, revokedTokens);
}

function publicUser(u) {
  const { password, ...rest } = u;
  return rest;
}

function hasOverlap(startA, endA, startB, endB) {
  return new Date(startA) <= new Date(endB) && new Date(startB) <= new Date(endA);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

// ---------- Server ----------
const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = parsedUrl.pathname;
  const method = req.method;

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS'
    });
    return res.end();
  }

  try {
    // Health
    if (pathname === '/api/health' && method === 'GET') {
      return sendJson(res, 200, { status: 'ok', service: 'PropertySphere API', mode: 'local-no-docker', timestamp: new Date().toISOString() });
    }

    // AUTH: Register
    if (pathname === '/api/auth/register' && method === 'POST') {
      const body = await parseBody(req);
      const name = (body.name || '').trim();
      const email = (body.email || '').trim().toLowerCase();
      const password = body.password || '';
      const role = ['owner', 'broker', 'tenant', 'facility_manager', 'admin'].includes(body.role) ? body.role : 'tenant';
      const phone = (body.phone || '').trim();

      if (!name || !email || password.length < 6) {
        return sendJson(res, 400, { error: 'Name, valid email, and password (min 6 characters) are required.' });
      }
      const db = readDb();
      if (db.users.some(u => u.email === email)) {
        return sendJson(res, 409, { error: 'An account with this email already exists.' });
      }
      const newUser = {
        id: 'u-' + crypto.randomUUID().slice(0, 8),
        name, email, password: hashPassword(password), role, phone,
        createdAt: new Date().toISOString()
      };
      db.users.push(newUser);
      addAudit(db, 'USER_REGISTER', name, `Created ${role} account (${email}).`);
      writeDb(db);
      const token = signToken({ id: newUser.id, email: newUser.email, role: newUser.role, name: newUser.name });
      return sendJson(res, 201, { token, user: publicUser(newUser) });
    }

    // AUTH: Login
    if (pathname === '/api/auth/login' && method === 'POST') {
      const body = await parseBody(req);
      const email = (body.email || '').trim().toLowerCase();
      const password = body.password || '';
      const db = readDb();
      const user = db.users.find(u => u.email === email);
      if (!user || !verifyPassword(password, user.password)) {
        return sendJson(res, 401, { error: 'Invalid email or password.' });
      }
      addAudit(db, 'USER_LOGIN', user.name, `Logged in as ${user.role}.`);
      writeDb(db);
      const token = signToken({ id: user.id, email: user.email, role: user.role, name: user.name });
      return sendJson(res, 200, { token, user: publicUser(user) });
    }

    // AUTH: Logout
    if (pathname === '/api/auth/logout' && method === 'POST') {
      const auth = req.headers['authorization'] || '';
      if (auth.startsWith('Bearer ')) revokedTokens.add(auth.slice(7));
      return sendJson(res, 200, { message: 'Logged out successfully.' });
    }

    // AUTH: Me
    if (pathname === '/api/auth/me' && method === 'GET') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Unauthorized' });
      const db = readDb();
      const full = db.users.find(u => u.id === user.id);
      if (!full) return sendJson(res, 401, { error: 'User not found' });
      return sendJson(res, 200, { user: publicUser(full) });
    }

    // BOOTSTRAP: Full dashboard state
    if (pathname === '/api/state' && method === 'GET') {
      const db = readDb();
      const totalProperties = db.properties.length;
      const leasedCount = db.leases.filter(l => l.status === 'active').length;
      const rentCollected = db.payments.filter(p => p.status === 'paid').reduce((s, p) => s + Number(p.amount || 0), 0);
      const pendingMaintenance = db.maintenance.filter(m => m.status !== 'resolved').length;
      const occupancyRate = totalProperties ? Math.round((leasedCount / totalProperties) * 100) : 0;
      return sendJson(res, 200, {
        stats: { totalProperties, leasedCount, rentCollected, pendingMaintenance, occupancyRate, openInquiries: db.inquiries.length },
        properties: db.properties,
        inquiries: db.inquiries,
        visits: db.visits,
        applications: db.applications,
        leases: db.leases,
        payments: db.payments,
        maintenance: db.maintenance,
        documents: db.documents,
        auditLogs: db.auditLogs
      });
    }

    // PROPERTIES: Add
    if (pathname === '/api/properties' && method === 'POST') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please login to add a property.' });
      const body = await parseBody(req);
      if (!body.title || !body.city || !body.rent) {
        return sendJson(res, 400, { error: 'Title, city, and monthly rent are required.' });
      }
      const db = readDb();
      const prop = {
        id: 'p-' + crypto.randomUUID().slice(0, 6),
        title: body.title.trim(),
        city: body.city.trim(),
        locality: (body.locality || 'Central').trim(),
        type: body.type || 'Apartment',
        bhk: Number(body.bhk) || 2,
        areaSqFt: Number(body.areaSqFt) || 1200,
        rent: Number(body.rent),
        deposit: Number(body.deposit) || Number(body.rent) * 2,
        status: 'available',
        ownerId: user.id,
        lat: Number(body.lat) || 28.6139,
        lng: Number(body.lng) || 77.2090,
        image: body.image || 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=900&q=80',
        amenities: Array.isArray(body.amenities) ? body.amenities : ['Parking', 'Security', 'Power Backup'],
        description: body.description || 'Well-maintained property listed on PropertySphere.'
      };
      db.properties.unshift(prop);
      addAudit(db, 'PROPERTY_ADDED', user.name, `Listed "${prop.title}" in ${prop.city}.`);
      writeDb(db);
      return sendJson(res, 201, prop);
    }

    // PROPERTIES: Delete
    if (pathname.startsWith('/api/properties/') && method === 'DELETE') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Unauthorized' });
      const id = pathname.split('/')[3];
      const db = readDb();
      const prop = db.properties.find(p => p.id === id);
      if (!prop) return sendJson(res, 404, { error: 'Property not found.' });
      db.properties = db.properties.filter(p => p.id !== id);
      addAudit(db, 'PROPERTY_DELETED', user.name, `Removed property "${prop.title}".`);
      writeDb(db);
      return sendJson(res, 200, { deleted: true });
    }

    // INQUIRIES
    if (pathname === '/api/inquiries' && method === 'POST') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please login to submit an inquiry.' });
      const body = await parseBody(req);
      const db = readDb();
      const inq = {
        id: 'inq-' + crypto.randomUUID().slice(0, 6),
        propertyId: body.propertyId,
        userId: user.id,
        name: user.name,
        message: (body.message || 'Interested in this property.').trim(),
        status: 'open',
        createdAt: new Date().toISOString()
      };
      db.inquiries.unshift(inq);
      addAudit(db, 'INQUIRY_CREATED', user.name, `Submitted inquiry for property ${body.propertyId}.`);
      writeDb(db);
      return sendJson(res, 201, inq);
    }

    // VISITS
    if (pathname === '/api/visits' && method === 'POST') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please login to schedule a visit.' });
      const body = await parseBody(req);
      const db = readDb();
      const visit = {
        id: 'v-' + crypto.randomUUID().slice(0, 6),
        propertyId: body.propertyId,
        userId: user.id,
        visitorName: user.name,
        date: body.date || '2026-12-25',
        time: body.time || '11:00',
        status: 'scheduled',
        createdAt: new Date().toISOString()
      };
      db.visits.unshift(visit);
      addAudit(db, 'VISIT_SCHEDULED', user.name, `Scheduled site visit on ${visit.date} at ${visit.time}.`);
      writeDb(db);
      return sendJson(res, 201, visit);
    }

    // APPLICATIONS
    if (pathname === '/api/applications' && method === 'POST') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please login to apply.' });
      const body = await parseBody(req);
      const db = readDb();
      const dup = db.applications.find(a => a.propertyId === body.propertyId && a.userId === user.id && a.status === 'pending');
      if (dup) return sendJson(res, 409, { error: 'You already have a pending application for this property.' });
      const app = {
        id: 'app-' + crypto.randomUUID().slice(0, 6),
        propertyId: body.propertyId,
        userId: user.id,
        applicantName: user.name,
        monthlyIncome: Number(body.monthlyIncome) || 100000,
        moveInDate: body.moveInDate || '2027-01-01',
        status: 'pending',
        createdAt: new Date().toISOString()
      };
      db.applications.unshift(app);
      addAudit(db, 'APPLICATION_SUBMITTED', user.name, `Applied for property ${body.propertyId}.`);
      writeDb(db);
      return sendJson(res, 201, app);
    }

    // APPLICATIONS: Approve -> Creates lease (checks no overlapping active lease!)
    if (pathname.match(/^\/api\/applications\/[^/]+\/approve$/) && method === 'POST') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Unauthorized' });
      const appId = pathname.split('/')[3];
      const db = readDb();
      const app = db.applications.find(a => a.id === appId);
      if (!app) return sendJson(res, 404, { error: 'Application not found.' });
      const prop = db.properties.find(p => p.id === app.propertyId);
      if (!prop) return sendJson(res, 404, { error: 'Property not found.' });

      const startDate = app.moveInDate;
      const d = new Date(startDate);
      d.setFullYear(d.getFullYear() + 1);
      d.setDate(d.getDate() - 1);
      const endDate = d.toISOString().slice(0, 10);

      const conflict = db.leases.find(l => l.propertyId === prop.id && l.status === 'active' && hasOverlap(l.startDate, l.endDate, startDate, endDate));
      if (conflict) {
        return sendJson(res, 409, { error: 'Overlapping active lease exists for this unit during the selected period.' });
      }
      app.status = 'approved';
      const lease = {
        id: 'l-' + crypto.randomUUID().slice(0, 6),
        propertyId: prop.id,
        tenantId: app.userId,
        tenantName: app.applicantName,
        startDate,
        endDate,
        monthlyRent: prop.rent,
        deposit: prop.deposit,
        status: 'active',
        eSigned: true,
        createdAt: new Date().toISOString()
      };
      prop.status = 'leased';
      db.leases.unshift(lease);
      addAudit(db, 'LEASE_ACTIVATED', user.name, `Approved application and activated lease for ${prop.title}.`);
      writeDb(db);
      return sendJson(res, 200, { application: app, lease });
    }

    // PAYMENTS: Record rent payment
    if (pathname === '/api/payments' && method === 'POST') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Unauthorized' });
      const body = await parseBody(req);
      const db = readDb();
      const lease = db.leases.find(l => l.id === body.leaseId);
      if (!lease) return sendJson(res, 404, { error: 'Lease not found.' });
      const pay = {
        id: 'pay-' + crypto.randomUUID().slice(0, 6),
        leaseId: lease.id,
        propertyId: lease.propertyId,
        tenantName: lease.tenantName,
        amount: Number(body.amount) || lease.monthlyRent,
        month: body.month || new Date().toISOString().slice(0, 7),
        method: body.method || 'UPI Sandbox',
        txnId: 'TXN-PS-' + Math.floor(100000 + Math.random() * 900000),
        status: 'paid',
        paidAt: new Date().toISOString()
      };
      db.payments.unshift(pay);
      addAudit(db, 'RENT_PAID', user.name, `Paid ₹${pay.amount} for ${pay.month} (${pay.txnId}).`);
      writeDb(db);
      return sendJson(res, 201, pay);
    }

    // MAINTENANCE: Create
    if (pathname === '/api/maintenance' && method === 'POST') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please login to raise a maintenance ticket.' });
      const body = await parseBody(req);
      if (!body.title) return sendJson(res, 400, { error: 'Issue title is required.' });
      const db = readDb();
      const ticket = {
        id: 'm-' + crypto.randomUUID().slice(0, 6),
        propertyId: body.propertyId || (db.properties[0] && db.properties[0].id) || 'p1',
        title: body.title.trim(),
        category: body.category || 'General',
        priority: body.priority || 'medium',
        description: (body.description || '').trim(),
        reportedBy: user.name,
        status: 'open',
        createdAt: new Date().toISOString()
      };
      db.maintenance.unshift(ticket);
      addAudit(db, 'MAINTENANCE_CREATED', user.name, `Raised ticket: "${ticket.title}".`);
      writeDb(db);
      return sendJson(res, 201, ticket);
    }

    // MAINTENANCE: Update status
    if (pathname.startsWith('/api/maintenance/') && method === 'PATCH') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Unauthorized' });
      const id = pathname.split('/')[3];
      const body = await parseBody(req);
      const db = readDb();
      const ticket = db.maintenance.find(m => m.id === id);
      if (!ticket) return sendJson(res, 404, { error: 'Ticket not found.' });
      ticket.status = body.status || 'resolved';
      addAudit(db, 'MAINTENANCE_UPDATED', user.name, `Marked "${ticket.title}" as ${ticket.status}.`);
      writeDb(db);
      return sendJson(res, 200, ticket);
    }

    // DOCUMENTS: Add
    if (pathname === '/api/documents' && method === 'POST') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Unauthorized' });
      const body = await parseBody(req);
      const db = readDb();
      const doc = {
        id: 'd-' + crypto.randomUUID().slice(0, 6),
        propertyId: body.propertyId || 'p1',
        title: (body.title || 'Uploaded Document').trim(),
        category: body.category || 'General',
        ownerRole: user.role,
        uploadedBy: user.name,
        fileSize: body.fileSize || '240 KB',
        createdAt: new Date().toISOString()
      };
      db.documents.unshift(doc);
      addAudit(db, 'DOCUMENT_UPLOADED', user.name, `Added document "${doc.title}".`);
      writeDb(db);
      return sendJson(res, 201, doc);
    }

    // Serve static frontend files
    let filePath = path.join(FRONTEND_DIR, pathname === '/' ? 'index.html' : pathname);
    if (!filePath.startsWith(FRONTEND_DIR)) {
      res.writeHead(403);
      return res.end('Forbidden');
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(FRONTEND_DIR, 'index.html');
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);

  } catch (err) {
    console.error(err);
    sendJson(res, 500, { error: err.message || 'Internal server error' });
  }
});

server.listen(PORT, () => {
  console.log(`\n🚀 PropertySphere running at: http://localhost:${PORT}`);
  console.log(`✅ Zero Docker needed | Local JSON DB: ${DB_PATH}\n`);
});

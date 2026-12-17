const API = '';
let state = { stats: {}, properties: [], inquiries: [], visits: [], applications: [], leases: [], payments: [], maintenance: [], documents: [], auditLogs: [] };
let currentUser = JSON.parse(localStorage.getItem('ps_user') || 'null');
let token = localStorage.getItem('ps_token') || '';

function showToast(msg, isError = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast show' + (isError ? ' error' : '');
  setTimeout(() => t.className = 'toast', 3200);
}

function fmtINR(n) {
  return '₹' + Number(n || 0).toLocaleString('en-IN');
}

function propTitle(id) {
  const p = state.properties.find(x => x.id === id);
  return p ? p.title : id;
}

async function apiFetch(url, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (token) headers['Authorization'] = 'Bearer ' + token;
  const res = await fetch(API + url, { ...opts, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function updateUserUI() {
  const overlay = document.getElementById('authOverlay');
  if (!currentUser || !token) {
    overlay.classList.remove('hidden');
    return;
  }
  overlay.classList.add('hidden');
  document.getElementById('userName').textContent = currentUser.name;
  document.getElementById('userRole').textContent = currentUser.role.replace('_', ' ');
  document.getElementById('userAvatar').textContent = currentUser.name.split(' ').map(s => s[0]).join('').slice(0, 2).toUpperCase();
}

async function loadState() {
  try {
    state = await apiFetch('/api/state');
    renderAll();
  } catch (err) {
    showToast(err.message, true);
  }
}

function renderAll() {
  renderDashboard();
  renderProperties();
  renderVisits();
  renderLeases();
  renderPayments();
  renderMaintenance();
  renderDocuments();
  renderAudit();
  populatePropertySelects();
}

function renderDashboard() {
  const s = state.stats || {};
  document.getElementById('kpiGrid').innerHTML = `
    <div class="kpi-card"><div class="kpi-label">Total Properties</div><div class="kpi-value">${s.totalProperties || 0}</div><div class="kpi-trend">Active across cities</div></div>
    <div class="kpi-card"><div class="kpi-label">Active Leases</div><div class="kpi-value">${s.leasedCount || 0}</div><div class="kpi-trend">${s.occupancyRate || 0}% occupancy</div></div>
    <div class="kpi-card"><div class="kpi-label">Rent Collected</div><div class="kpi-value">${fmtINR(s.rentCollected || 0)}</div><div class="kpi-trend">Sandbox ledger verified</div></div>
    <div class="kpi-card"><div class="kpi-label">Open Maintenance</div><div class="kpi-value">${s.pendingMaintenance || 0}</div><div class="kpi-trend">${s.openInquiries || 0} total inquiries</div></div>
  `;

  const avail = state.properties.filter(p => p.status === 'available').length;
  const leased = state.properties.filter(p => p.status === 'leased').length;
  const total = Math.max(1, state.properties.length);
  const resolved = state.maintenance.filter(m => m.status === 'resolved').length;
  const mTotal = Math.max(1, state.maintenance.length);

  document.getElementById('analyticsBars').innerHTML = `
    <div class="bar-row"><div class="bar-meta"><span>Available Units</span><span>${avail} / ${total}</span></div><div class="bar-track"><div class="bar-fill" style="width:${(avail/total)*100}%"></div></div></div>
    <div class="bar-row"><div class="bar-meta"><span>Occupied (Leased)</span><span>${leased} / ${total}</span></div><div class="bar-track"><div class="bar-fill" style="width:${(leased/total)*100}%"></div></div></div>
    <div class="bar-row"><div class="bar-meta"><span>Maintenance Resolved</span><span>${resolved} / ${mTotal}</span></div><div class="bar-track"><div class="bar-fill" style="width:${(resolved/mTotal)*100}%"></div></div></div>
  `;

  document.getElementById('dashboardActivity').innerHTML = state.auditLogs.slice(0, 5).map(l => `
    <div style="padding:9px 0; border-bottom:1px solid var(--border); font-size:0.84rem;">
      <strong style="color:var(--primary)">${l.actor}</strong>: ${l.detail}
      <div style="font-size:0.73rem; color:var(--muted)">${new Date(l.time).toLocaleString()}</div>
    </div>
  `).join('') || '<p style="color:var(--muted)">No recent activity.</p>';
}

function renderProperties() {
  const q = (document.getElementById('searchInput').value || '').toLowerCase();
  const type = document.getElementById('typeFilter').value;
  const status = document.getElementById('statusFilter').value;

  const filtered = state.properties.filter(p => {
    const matchQ = !q || `${p.title} ${p.city} ${p.locality}`.toLowerCase().includes(q);
    const matchT = !type || p.type === type;
    const matchS = !status || p.status === status;
    return matchQ && matchT && matchS;
  });

  document.getElementById('propertiesGrid').innerHTML = filtered.map(p => `
    <article class="prop-card">
      <img class="prop-img" src="${p.image}" alt="${p.title}" />
      <div class="prop-body">
        <div style="display:flex; justify-content:space-between; align-items:start; gap:8px;">
          <div class="prop-title">${p.title}</div>
          <span class="badge ${p.status === 'available' ? 'badge-green' : 'badge-amber'}">${p.status}</span>
        </div>
        <div class="prop-loc">${p.locality}, ${p.city} • ${p.bhk} BHK • ${p.areaSqFt} sq.ft</div>
        <div class="prop-price">${fmtINR(p.rent)} <span>/ month</span></div>
        <div class="tag-row">${(p.amenities || []).slice(0, 3).map(a => `<span class="badge badge-blue">${a}</span>`).join('')}</div>
        <div class="prop-actions">
          <button class="btn btn-outline btn-sm" onclick="openInquire('${p.id}')">Inquire</button>
          <button class="btn btn-outline btn-sm" onclick="openVisit('${p.id}')">Visit</button>
          ${p.status === 'available' ? `<button class="btn btn-primary btn-sm" onclick="openApply('${p.id}')">Apply</button>` : ''}
        </div>
      </div>
    </article>
  `).join('') || '<p style="color:var(--muted)">No properties match your filters.</p>';
}

function renderVisits() {
  document.getElementById('inquiriesTable').innerHTML = state.inquiries.map(i => `
    <tr><td>${propTitle(i.propertyId)}</td><td>${i.name}</td><td>${i.message}</td><td><span class="badge badge-blue">${i.status}</span></td><td>${new Date(i.createdAt).toLocaleDateString()}</td></tr>
  `).join('');
  document.getElementById('visitsTable').innerHTML = state.visits.map(v => `
    <tr><td>${propTitle(v.propertyId)}</td><td>${v.visitorName}</td><td>${v.date}</td><td>${v.time}</td><td><span class="badge badge-green">${v.status}</span></td></tr>
  `).join('');
}

function renderLeases() {
  document.getElementById('applicationsTable').innerHTML = state.applications.map(a => `
    <tr>
      <td>${propTitle(a.propertyId)}</td><td>${a.applicantName}</td><td>${fmtINR(a.monthlyIncome)}</td><td>${a.moveInDate}</td>
      <td><span class="badge ${a.status === 'approved' ? 'badge-green' : 'badge-amber'}">${a.status}</span></td>
      <td>${a.status === 'pending' ? `<button class="btn btn-primary btn-sm" onclick="approveApp('${a.id}')">Approve &amp; Lease</button>` : '—'}</td>
    </tr>
  `).join('');
  document.getElementById('leasesTable').innerHTML = state.leases.map(l => `
    <tr><td>${propTitle(l.propertyId)}</td><td>${l.tenantName}</td><td>${l.startDate} → ${l.endDate}</td><td>${fmtINR(l.monthlyRent)}</td><td>${fmtINR(l.deposit)}</td><td><span class="badge badge-green">${l.status}</span></td></tr>
  `).join('');
}

function renderPayments() {
  document.getElementById('paymentsTable').innerHTML = state.payments.map(p => `
    <tr><td><code>${p.txnId}</code></td><td>${p.tenantName}</td><td>${p.month}</td><td>${p.method}</td><td>${fmtINR(p.amount)}</td><td><span class="badge badge-green">${p.status}</span></td></tr>
  `).join('');
}

function renderMaintenance() {
  document.getElementById('maintenanceTable').innerHTML = state.maintenance.map(m => `
    <tr>
      <td><strong>${m.title}</strong></td><td>${propTitle(m.propertyId)}</td><td>${m.category}</td>
      <td><span class="badge ${m.priority === 'high' ? 'badge-red' : m.priority === 'medium' ? 'badge-amber' : 'badge-blue'}">${m.priority}</span></td>
      <td>${m.reportedBy}</td>
      <td><span class="badge ${m.status === 'resolved' ? 'badge-green' : 'badge-amber'}">${m.status.replace('_', ' ')}</span></td>
      <td>${m.status !== 'resolved' ? `<button class="btn btn-outline btn-sm" onclick="resolveTicket('${m.id}')">Mark Resolved</button>` : 'Done'}</td>
    </tr>
  `).join('');
}

function renderDocuments() {
  document.getElementById('documentsTable').innerHTML = state.documents.map(d => `
    <tr><td>${d.title}</td><td><span class="badge badge-blue">${d.category}</span></td><td>${d.uploadedBy}</td><td>${d.fileSize}</td><td>${new Date(d.createdAt).toLocaleDateString()}</td></tr>
  `).join('');
}

function renderAudit() {
  document.getElementById('auditTable').innerHTML = state.auditLogs.map(l => `
    <tr><td><span class="badge badge-blue">${l.action}</span></td><td>${l.actor}</td><td>${l.detail}</td><td>${new Date(l.time).toLocaleString()}</td></tr>
  `).join('');
}

function populatePropertySelects() {
  const opts = state.properties.map(p => `<option value="${p.id}">${p.title} (${p.city})</option>`).join('');
  document.getElementById('maintProp').innerHTML = opts;
  document.getElementById('docProp').innerHTML = opts;
  document.getElementById('payLease').innerHTML = state.leases.filter(l => l.status === 'active').map(l =>
    `<option value="${l.id}">${propTitle(l.propertyId)} — ${l.tenantName} (${fmtINR(l.monthlyRent)})</option>`
  ).join('') || '<option value="">No active leases</option>';
}

// Modal Actions
function openModal(id) { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => closeModal(b.dataset.close)));

window.openInquire = (propId) => {
  document.getElementById('modalActionTitle').textContent = 'Submit Inquiry — ' + propTitle(propId);
  document.getElementById('modalActionBody').innerHTML = `
    <form onsubmit="submitInquiry(event, '${propId}')">
      <div class="form-group"><label>Message</label><textarea id="inqMsg" rows="3" required placeholder="Ask about availability, parking, lease terms..."></textarea></div>
      <button type="submit" class="btn btn-primary btn-block">Send Inquiry</button>
    </form>`;
  openModal('modalAction');
};
window.submitInquiry = async (e, propId) => {
  e.preventDefault();
  try {
    await apiFetch('/api/inquiries', { method: 'POST', body: JSON.stringify({ propertyId: propId, message: document.getElementById('inqMsg').value }) });
    closeModal('modalAction'); showToast('Inquiry sent!'); loadState();
  } catch (err) { showToast(err.message, true); }
};

window.openVisit = (propId) => {
  document.getElementById('modalActionTitle').textContent = 'Schedule Site Visit — ' + propTitle(propId);
  document.getElementById('modalActionBody').innerHTML = `
    <form onsubmit="submitVisit(event, '${propId}')">
      <div class="form-group"><label>Preferred Date</label><input type="date" id="visDate" value="2026-12-22" required /></div>
      <div class="form-group"><label>Preferred Time</label><input type="time" id="visTime" value="11:00" required /></div>
      <button type="submit" class="btn btn-primary btn-block">Confirm Visit</button>
    </form>`;
  openModal('modalAction');
};
window.submitVisit = async (e, propId) => {
  e.preventDefault();
  try {
    await apiFetch('/api/visits', { method: 'POST', body: JSON.stringify({ propertyId: propId, date: document.getElementById('visDate').value, time: document.getElementById('visTime').value }) });
    closeModal('modalAction'); showToast('Site visit scheduled!'); loadState();
  } catch (err) { showToast(err.message, true); }
};

window.openApply = (propId) => {
  document.getElementById('modalActionTitle').textContent = 'Apply for Lease — ' + propTitle(propId);
  document.getElementById('modalActionBody').innerHTML = `
    <form onsubmit="submitApp(event, '${propId}')">
      <div class="form-group"><label>Monthly Income (₹)</label><input type="number" id="appIncome" value="120000" required /></div>
      <div class="form-group"><label>Desired Move-in Date</label><input type="date" id="appDate" value="2027-01-01" required /></div>
      <button type="submit" class="btn btn-primary btn-block">Submit Application</button>
    </form>`;
  openModal('modalAction');
};
window.submitApp = async (e, propId) => {
  e.preventDefault();
  try {
    await apiFetch('/api/applications', { method: 'POST', body: JSON.stringify({ propertyId: propId, monthlyIncome: document.getElementById('appIncome').value, moveInDate: document.getElementById('appDate').value }) });
    closeModal('modalAction'); showToast('Application submitted!'); loadState();
  } catch (err) { showToast(err.message, true); }
};

window.approveApp = async (appId) => {
  try {
    await apiFetch(`/api/applications/${appId}/approve`, { method: 'POST' });
    showToast('Application approved & lease activated!'); loadState();
  } catch (err) { showToast(err.message, true); }
};

window.resolveTicket = async (id) => {
  try {
    await apiFetch(`/api/maintenance/${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'resolved' }) });
    showToast('Ticket marked resolved.'); loadState();
  } catch (err) { showToast(err.message, true); }
};

// Navigation
const titles = {
  dashboard: ['Dashboard Overview', 'Real-time rental lifecycle analytics & portfolio health'],
  properties: ['Property Listings', 'Browse, search, filter, and manage properties'],
  visits: ['Inquiries & Site Visits', 'Track prospective tenant inquiries and scheduled visits'],
  leases: ['Applications & Leases', 'Approve applications with conflict-free lease validation'],
  payments: ['Rent & Payments', 'Sandbox payment ledger and digital receipts'],
  maintenance: ['Maintenance Requests', 'Track and resolve facility tickets'],
  documents: ['Documents Vault', 'Secure lease, KYC, and ownership records'],
  audit: ['Audit Logs', 'Complete history of platform events and actions']
};
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const v = btn.dataset.view;
    document.querySelectorAll('.view').forEach(sec => sec.classList.remove('active'));
    document.getElementById('view-' + v).classList.add('active');
    document.getElementById('pageTitle').textContent = titles[v][0];
    document.getElementById('pageSub').textContent = titles[v][1];
  });
});

// Auth tabs & demo chips
document.getElementById('tabLogin').addEventListener('click', () => {
  document.getElementById('tabLogin').classList.add('active');
  document.getElementById('tabRegister').classList.remove('active');
  document.getElementById('loginForm').style.display = 'block';
  document.getElementById('registerForm').style.display = 'none';
});
document.getElementById('tabRegister').addEventListener('click', () => {
  document.getElementById('tabRegister').classList.add('active');
  document.getElementById('tabLogin').classList.remove('active');
  document.getElementById('registerForm').style.display = 'block';
  document.getElementById('loginForm').style.display = 'none';
});
document.querySelectorAll('.demo-chip').forEach(c => {
  c.addEventListener('click', () => {
    document.getElementById('tabLogin').click();
    document.getElementById('loginEmail').value = c.dataset.email;
    document.getElementById('loginPassword').value = c.dataset.pass;
  });
});

// Login submit
document.getElementById('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  try {
    const res = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: document.getElementById('loginEmail').value, password: document.getElementById('loginPassword').value })
    });
    token = res.token; currentUser = res.user;
    localStorage.setItem('ps_token', token);
    localStorage.setItem('ps_user', JSON.stringify(currentUser));
    updateUserUI(); showToast('Welcome back, ' + currentUser.name + '!'); loadState();
  } catch (err) { showToast(err.message, true); }
});

// Register submit
document.getElementById('registerForm').addEventListener('submit', async e => {
  e.preventDefault();
  try {
    const res = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: document.getElementById('regName').value,
        email: document.getElementById('regEmail').value,
        phone: document.getElementById('regPhone').value,
        role: document.getElementById('regRole').value,
        password: document.getElementById('regPassword').value
      })
    });
    token = res.token; currentUser = res.user;
    localStorage.setItem('ps_token', token);
    localStorage.setItem('ps_user', JSON.stringify(currentUser));
    updateUserUI(); showToast('Account created! Welcome, ' + currentUser.name); loadState();
  } catch (err) { showToast(err.message, true); }
});

// Logout
document.getElementById('logoutBtn').addEventListener('click', async () => {
  try { await apiFetch('/api/auth/logout', { method: 'POST' }); } catch {}
  token = ''; currentUser = null;
  localStorage.removeItem('ps_token'); localStorage.removeItem('ps_user');
  updateUserUI(); showToast('Logged out successfully.');
});

// Top buttons & filters
document.getElementById('btnOpenAddProp').addEventListener('click', () => openModal('modalAddProp'));
document.getElementById('btnQuickMaintenance').addEventListener('click', () => openModal('modalAddMaint'));
document.getElementById('btnOpenAddMaint').addEventListener('click', () => openModal('modalAddMaint'));
document.getElementById('btnOpenPayRent').addEventListener('click', () => openModal('modalPayRent'));
document.getElementById('btnOpenAddDoc').addEventListener('click', () => openModal('modalAddDoc'));
['searchInput', 'typeFilter', 'statusFilter'].forEach(id => document.getElementById(id).addEventListener('input', renderProperties));

// Add Property
document.getElementById('addPropForm').addEventListener('submit', async e => {
  e.preventDefault();
  try {
    await apiFetch('/api/properties', {
      method: 'POST',
      body: JSON.stringify({
        title: document.getElementById('propTitle').value,
        city: document.getElementById('propCity').value,
        locality: document.getElementById('propLocality').value,
        type: document.getElementById('propType').value,
        bhk: document.getElementById('propBhk').value,
        areaSqFt: document.getElementById('propArea').value,
        rent: document.getElementById('propRent').value,
        deposit: document.getElementById('propDeposit').value,
        description: document.getElementById('propDesc').value
      })
    });
    e.target.reset(); closeModal('modalAddProp'); showToast('Property listed!'); loadState();
  } catch (err) { showToast(err.message, true); }
});

// Add Maintenance
document.getElementById('addMaintForm').addEventListener('submit', async e => {
  e.preventDefault();
  try {
    await apiFetch('/api/maintenance', {
      method: 'POST',
      body: JSON.stringify({
        propertyId: document.getElementById('maintProp').value,
        title: document.getElementById('maintTitle').value,
        category: document.getElementById('maintCat').value,
        priority: document.getElementById('maintPri').value,
        description: document.getElementById('maintDesc').value
      })
    });
    e.target.reset(); closeModal('modalAddMaint'); showToast('Maintenance ticket created!'); loadState();
  } catch (err) { showToast(err.message, true); }
});

// Pay Rent
document.getElementById('payRentForm').addEventListener('submit', async e => {
  e.preventDefault();
  try {
    await apiFetch('/api/payments', {
      method: 'POST',
      body: JSON.stringify({
        leaseId: document.getElementById('payLease').value,
        month: document.getElementById('payMonth').value,
        method: document.getElementById('payMethod').value
      })
    });
    closeModal('modalPayRent'); showToast('Rent payment recorded (sandbox)!'); loadState();
  } catch (err) { showToast(err.message, true); }
});

// Add Document
document.getElementById('addDocForm').addEventListener('submit', async e => {
  e.preventDefault();
  try {
    await apiFetch('/api/documents', {
      method: 'POST',
      body: JSON.stringify({
        title: document.getElementById('docTitle').value,
        category: document.getElementById('docCat').value,
        propertyId: document.getElementById('docProp').value
      })
    });
    e.target.reset(); closeModal('modalAddDoc'); showToast('Document record saved!'); loadState();
  } catch (err) { showToast(err.message, true); }
});

// Boot
updateUserUI();
loadState();

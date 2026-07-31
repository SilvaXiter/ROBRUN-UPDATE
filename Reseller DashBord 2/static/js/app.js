// Global State
let currentUser = null;
let productsData = [];
let myKeysData = [];
let adminUsersData = [];
let adminKeysData = [];
let adminProductsData = [];
let currentCategoryFilter = 'External';
let currentAdminKeyFilter = 'all';

// On Document Load
document.addEventListener('DOMContentLoaded', () => {
  checkAuth();
});

// Toast Notifications Engine
function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  
  let icon = 'fa-check-circle';
  if (type === 'error') icon = 'fa-circle-xmark';
  if (type === 'warning') icon = 'fa-triangle-exclamation';

  toast.innerHTML = `<i class="fa-solid ${icon}"></i> <span>${message}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    toast.style.transition = 'all 0.3s ease-out';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// Modal Control
function openModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.add('active');
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.remove('active');
}

// Copy to Clipboard Helper
function copyToClipboard(text, btnElement) {
  navigator.clipboard.writeText(text).then(() => {
    showToast('License key copied to clipboard!', 'success');
    if (btnElement) {
      const originalText = btnElement.innerHTML;
      btnElement.innerHTML = '<i class="fa-solid fa-check"></i> Copied!';
      btnElement.style.background = 'var(--emerald-success)';
      btnElement.style.color = '#000';
      setTimeout(() => {
        btnElement.innerHTML = originalText;
        btnElement.style.background = '';
        btnElement.style.color = '';
      }, 2000);
    }
  }).catch(() => {
    showToast('Failed to copy key.', 'error');
  });
}

// AUTH HANDLERS
async function checkAuth() {
  try {
    const res = await fetch('/api/auth/me');
    const data = await res.json();
    if (data.logged_in && data.user) {
      currentUser = data.user;
      renderAppView();
    } else {
      currentUser = null;
      renderAuthView();
    }
  } catch (err) {
    console.error('Auth check error:', err);
    renderAuthView();
  }
}

function renderAuthView() {
  document.getElementById('auth-view').style.display = 'flex';
  document.getElementById('app-view').style.display = 'none';
}

function renderAppView() {
  document.getElementById('auth-view').style.display = 'none';
  document.getElementById('app-view').style.display = 'block';

  // Update UI user details
  document.getElementById('user-display-name').innerText = currentUser.username;
  document.getElementById('user-avatar').innerText = currentUser.username.charAt(0).toUpperCase();
  document.getElementById('user-balance-amount').innerText = `$${currentUser.balance.toFixed(2)}`;

  const roleBadge = document.getElementById('user-role-badge');
  roleBadge.innerText = currentUser.role.toUpperCase();
  if (currentUser.role === 'admin') {
    roleBadge.classList.add('admin');
    document.getElementById('admin-nav-group').style.display = 'block';
  } else {
    roleBadge.classList.remove('admin');
    document.getElementById('admin-nav-group').style.display = 'none';
  }

  // Load default dashboard
  switchNav('dashboard');
}

function switchAuthTab(tab) {
  const loginForm = document.getElementById('login-form');
  const regForm = document.getElementById('register-form');
  const tabs = document.querySelectorAll('.auth-tab-btn');

  if (tab === 'login') {
    loginForm.style.display = 'block';
    regForm.style.display = 'none';
    tabs[0].classList.add('active');
    tabs[1].classList.remove('active');
  } else {
    loginForm.style.display = 'none';
    regForm.style.display = 'block';
    tabs[0].classList.remove('active');
    tabs[1].classList.add('active');
  }
}

async function handleLogin(e) {
  e.preventDefault();
  const username = document.getElementById('login-username').value;
  const password = document.getElementById('login-password').value;

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (res.ok) {
      currentUser = data.user;
      showToast(`Welcome back, ${currentUser.username}!`, 'success');
      renderAppView();
    } else {
      showToast(data.error || 'Login failed', 'error');
    }
  } catch (err) {
    showToast('Server connection error', 'error');
  }
}

async function handleRegister(e) {
  e.preventDefault();
  const username = document.getElementById('reg-username').value;
  const email = document.getElementById('reg-email').value;
  const password = document.getElementById('reg-password').value;

  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password })
    });
    const data = await res.json();
    if (res.ok) {
      currentUser = data.user;
      showToast('Registration successful! Welcome to Silva Xiter Portal.', 'success');
      renderAppView();
    } else {
      showToast(data.error || 'Registration failed', 'error');
    }
  } catch (err) {
    showToast('Server connection error', 'error');
  }
}

async function handleLogout() {
  try {
    await fetch('/api/auth/logout', { method: 'POST' });
    currentUser = null;
    showToast('Logged out.', 'info');
    renderAuthView();
  } catch (err) {
    renderAuthView();
  }
}

// NAVIGATION HANDLER
function switchNav(viewName) {
  const views = document.querySelectorAll('.view-section');
  const navItems = document.querySelectorAll('.nav-item');
  const titleHeader = document.getElementById('header-page-title');

  views.forEach(v => v.classList.remove('active'));
  navItems.forEach(n => n.classList.remove('active'));

  const targetView = document.getElementById(`view-${viewName}`);
  const targetNav = document.getElementById(`nav-${viewName}`);

  if (targetView) targetView.classList.add('active');
  if (targetNav) targetNav.classList.add('active');

  const titles = {
    'dashboard': 'Reseller Overview Dashboard',
    'store': 'Software Product Catalog',
    'my-keys': 'My Purchased License Keys',
    'admin-users': 'Admin - User & Reseller Management',
    'admin-keys': 'Admin - License Key Stock & Generator',
    'admin-products': 'Admin - Product Catalog & Pricing'
  };

  titleHeader.innerText = titles[viewName] || 'Reseller Portal';

  // Load View Specific Data
  if (viewName === 'dashboard') loadDashboard();
  if (viewName === 'store') loadStoreProducts();
  if (viewName === 'my-keys') loadMyKeys();
  if (viewName === 'admin-users') loadAdminUsers();
  if (viewName === 'admin-keys') loadAdminKeys();
  if (viewName === 'admin-products') loadAdminProducts();
}

// RESELLER DASHBOARD
async function loadDashboard() {
  document.getElementById('dash-balance').innerText = `$${currentUser.balance.toFixed(2)}`;
  
  // Fetch products and keys count
  try {
    const [pRes, kRes] = await Promise.all([
      fetch('/api/products'),
      fetch('/api/keys/my')
    ]);
    const pData = await pRes.json();
    const kData = await kRes.json();

    productsData = pData.products || [];
    myKeysData = kData.keys || [];

    document.getElementById('dash-keys-bought').innerText = myKeysData.length;
    document.getElementById('dash-stock-count').innerText = productsData.filter(p => p.stock_count > 0).length;

    // Render featured products grid (first 4)
    const featuredContainer = document.getElementById('dash-featured-products');
    featuredContainer.innerHTML = '';
    
    productsData.slice(0, 4).forEach(prod => {
      featuredContainer.appendChild(createProductCard(prod));
    });
  } catch (err) {
    console.error('Error loading dashboard:', err);
  }
}

// STORE & PRODUCT CATALOG
async function loadStoreProducts() {
  try {
    const res = await fetch('/api/products');
    const data = await res.json();
    productsData = data.products || [];
    renderStoreProducts();
  } catch (err) {
    showToast('Failed to fetch product catalog', 'error');
  }
}

function filterProducts(category, btnElement) {
  currentCategoryFilter = category;
  const tabs = document.querySelectorAll('#view-store .tab-btn');
  tabs.forEach(t => t.classList.remove('active'));
  if (btnElement) btnElement.classList.add('active');
  renderStoreProducts();
}

function renderStoreProducts() {
  const container = document.getElementById('store-product-grid');
  const searchQuery = document.getElementById('store-search-input').value.toLowerCase();
  container.innerHTML = '';

  const filtered = productsData.filter(p => {
    const matchesCat = currentCategoryFilter === 'all' || p.category === currentCategoryFilter;
    const matchesSearch = p.name.toLowerCase().includes(searchQuery) || p.duration.toLowerCase().includes(searchQuery);
    return matchesCat && matchesSearch;
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div style="grid-column: 1/-1; text-align: center; color: var(--text-muted); padding: 40px;">No software products found.</div>`;
    return;
  }

  filtered.forEach(prod => {
    container.appendChild(createProductCard(prod));
  });
}

function createProductCard(prod) {
  const card = document.createElement('div');
  card.className = 'product-card';
  
  const isExternal = prod.category.toLowerCase() === 'external';
  const badgeClass = isExternal ? 'external' : 'internal';
  const stockDotClass = prod.stock_count > 0 ? '' : 'low';

  card.innerHTML = `
    <span class="product-badge ${badgeClass}">${prod.category}</span>
    <div class="product-header">
      <h3>${prod.name}</h3>
      <div class="duration-tag"><i class="fa-regular fa-clock"></i> Duration: ${prod.duration}</div>
    </div>
    
    <div class="product-price-box">
      <span class="currency">$</span>
      <span class="price">${prod.price.toFixed(2)}</span>
    </div>

    <div class="stock-indicator">
      <span class="stock-dot ${stockDotClass}"></span>
      <span>${prod.stock_count > 0 ? `${prod.stock_count} Keys Available` : 'Out of Stock'}</span>
    </div>

    <button class="btn btn-primary btn-block" ${prod.stock_count === 0 ? 'disabled style="opacity: 0.5; cursor: not-allowed;"' : ''} onclick="openBuyModal(${prod.id})">
      <i class="fa-solid fa-bolt"></i> ${prod.stock_count > 0 ? 'Buy License Key' : 'Out of Stock'}
    </button>
  `;
  return card;
}

// BUY KEY MODAL LOGIC
function openBuyModal(productId) {
  const product = productsData.find(p => p.id === productId);
  if (!product) return;

  document.getElementById('buy-product-id').value = product.id;
  document.getElementById('buy-product-name').value = product.name;
  document.getElementById('buy-product-price').value = `$${product.price.toFixed(2)}`;
  document.getElementById('buy-quantity').value = 1;
  
  updateBuyTotal();
  openModal('modal-buy-key');
}

function updateBuyTotal() {
  const productId = parseInt(document.getElementById('buy-product-id').value);
  const product = productsData.find(p => p.id === productId);
  const qty = parseInt(document.getElementById('buy-quantity').value) || 1;

  if (product) {
    const total = product.price * qty;
    document.getElementById('buy-total-cost').innerText = `$${total.toFixed(2)}`;
  }
}

async function submitBuyKey(e) {
  e.preventDefault();
  const product_id = parseInt(document.getElementById('buy-product-id').value);
  const quantity = parseInt(document.getElementById('buy-quantity').value);

  try {
    const res = await fetch('/api/keys/buy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id, quantity })
    });
    const data = await res.json();

    if (res.ok) {
      currentUser.balance = data.new_balance;
      document.getElementById('user-balance-amount').innerText = `$${currentUser.balance.toFixed(2)}`;
      closeModal('modal-buy-key');
      
      showToast(`Key Purchased Successfully!`, 'success');
      
      // Auto switch to My Keys to view the newly bought key
      switchNav('my-keys');
    } else {
      showToast(data.error || 'Purchase failed.', 'error');
    }
  } catch (err) {
    showToast('Network error during purchase.', 'error');
  }
}

// MY KEYS VIEW
async function loadMyKeys() {
  try {
    const res = await fetch('/api/keys/my');
    const data = await res.json();
    myKeysData = data.keys || [];
    renderMyKeys();
  } catch (err) {
    showToast('Failed to load purchased keys.', 'error');
  }
}

function renderMyKeys() {
  const tbody = document.getElementById('my-keys-table-body');
  const searchQuery = document.getElementById('keys-search-input').value.toLowerCase();
  tbody.innerHTML = '';

  const filtered = myKeysData.filter(k => {
    return k.key_code.toLowerCase().includes(searchQuery) ||
           k.product_name.toLowerCase().includes(searchQuery) ||
           k.category.toLowerCase().includes(searchQuery);
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-dim); padding: 30px;">No purchased keys found.</td></tr>`;
    return;
  }

  filtered.forEach(key => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td style="font-weight: 600; color: #fff;">${key.product_name}</td>
      <td><span class="badge ${key.category.toLowerCase() === 'external' ? 'badge-purchased' : 'badge-unused'}">${key.category}</span></td>
      <td>${key.duration}</td>
      <td><span class="key-code">${key.key_code}</span></td>
      <td>${new Date(key.purchased_at).toLocaleString()}</td>
      <td>
        <button class="copy-btn" onclick="copyToClipboard('${key.key_code}', this)">
          <i class="fa-regular fa-copy"></i> Copy Key
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

// ADMIN USER MANAGEMENT
async function loadAdminUsers() {
  try {
    const res = await fetch('/api/admin/users');
    const data = await res.json();
    adminUsersData = data.users || [];
    renderAdminUsers();
  } catch (err) {
    showToast('Failed to load reseller user list.', 'error');
  }
}

function renderAdminUsers() {
  const tbody = document.getElementById('admin-users-table-body');
  tbody.innerHTML = '';

  adminUsersData.forEach(u => {
    const tr = document.createElement('tr');
    const isSuspended = u.status === 'suspended';
    
    tr.innerHTML = `
      <td>#${u.id}</td>
      <td style="font-weight: 600; color: #fff;">${u.username}</td>
      <td>${u.email}</td>
      <td><span class="role-badge ${u.role}">${u.role.toUpperCase()}</span></td>
      <td style="color: var(--emerald-success); font-family: var(--font-mono); font-weight: 700;">$${u.balance.toFixed(2)}</td>
      <td><span class="badge ${isSuspended ? 'badge-suspended' : 'badge-active'}">${u.status}</span></td>
      <td>${new Date(u.created_at).toLocaleDateString()}</td>
      <td>
        <div style="display: flex; gap: 8px;">
          <button class="btn btn-secondary btn-sm" onclick="openUserBalanceModal(${u.id}, '${u.username}')">
            <i class="fa-solid fa-wallet"></i> Balance
          </button>
          ${u.role !== 'admin' ? `
            <button class="btn btn-sm ${isSuspended ? 'btn-primary' : 'btn-secondary'}" onclick="toggleUserStatus(${u.id}, '${u.status}')">
              ${isSuspended ? '<i class="fa-solid fa-unlock"></i> Activate' : '<i class="fa-solid fa-ban"></i> Suspend'}
            </button>
          ` : ''}
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function openUserBalanceModal(userId, username) {
  document.getElementById('bal-user-id').value = userId;
  document.getElementById('bal-username').value = username;
  document.getElementById('bal-amount').value = '';
  openModal('modal-user-balance');
}

async function submitUserBalance(e) {
  e.preventDefault();
  const userId = document.getElementById('bal-user-id').value;
  const action = document.getElementById('bal-action').value;
  const amount = parseFloat(document.getElementById('bal-amount').value);

  try {
    const res = await fetch(`/api/admin/users/${userId}/balance`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, amount })
    });
    const data = await res.json();
    if (res.ok) {
      showToast(data.message, 'success');
      closeModal('modal-user-balance');
      loadAdminUsers();
    } else {
      showToast(data.error || 'Failed to update balance', 'error');
    }
  } catch (err) {
    showToast('Network error.', 'error');
  }
}

async function toggleUserStatus(userId, currentStatus) {
  const newStatus = currentStatus === 'active' ? 'suspended' : 'active';
  try {
    const res = await fetch(`/api/admin/users/${userId}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus })
    });
    const data = await res.json();
    if (res.ok) {
      showToast(data.message, 'success');
      loadAdminUsers();
    } else {
      showToast(data.error, 'error');
    }
  } catch (err) {
    showToast('Network error.', 'error');
  }
}

// ADMIN LICENSE KEYS INVENTORY
async function loadAdminKeys() {
  try {
    const res = await fetch('/api/admin/keys');
    const data = await res.json();
    adminKeysData = data.keys || [];
    renderAdminKeys();
  } catch (err) {
    showToast('Failed to load license inventory.', 'error');
  }
}

function filterAdminKeys(statusFilter, btnElement) {
  currentAdminKeyFilter = statusFilter;
  const tabs = document.querySelectorAll('#view-admin-keys .tab-btn');
  tabs.forEach(t => t.classList.remove('active'));
  if (btnElement) btnElement.classList.add('active');
  renderAdminKeys();
}

function renderAdminKeys() {
  const tbody = document.getElementById('admin-keys-table-body');
  tbody.innerHTML = '';

  const filtered = adminKeysData.filter(k => {
    return currentAdminKeyFilter === 'all' || k.status === currentAdminKeyFilter;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-dim); padding: 30px;">No license keys match filter.</td></tr>`;
    return;
  }

  filtered.forEach(k => {
    const tr = document.createElement('tr');
    let statusBadge = 'badge-unused';
    if (k.status === 'purchased') statusBadge = 'badge-purchased';
    if (k.status === 'revoked') statusBadge = 'badge-revoked';

    tr.innerHTML = `
      <td>#${k.id}</td>
      <td style="font-weight: 600; color: #fff;">${k.product_name}</td>
      <td><span class="key-code">${k.key_code}</span></td>
      <td><span class="badge ${statusBadge}">${k.status}</span></td>
      <td>${k.reseller_name || '<span style="color: var(--text-dim)">Unassigned</span>'}</td>
      <td>${k.purchased_at ? new Date(k.purchased_at).toLocaleString() : '-'}</td>
      <td>
        <button class="logout-btn" onclick="deleteAdminKey(${k.id})" title="Delete Key">
          <i class="fa-solid fa-trash-can"></i>
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function openBulkKeyModal() {
  const select = document.getElementById('bulk-product-id');
  select.innerHTML = '';
  productsData.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.innerText = `[${p.category}] ${p.name} ($${p.price.toFixed(2)})`;
    select.appendChild(opt);
  });
  document.getElementById('bulk-custom-keys').value = '';
  openModal('modal-bulk-keys');
}

async function submitBulkKeys(e) {
  e.preventDefault();
  const product_id = parseInt(document.getElementById('bulk-product-id').value);
  const count = parseInt(document.getElementById('bulk-key-count').value);
  const custom_keys = document.getElementById('bulk-custom-keys').value;

  try {
    const res = await fetch('/api/admin/keys/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id, count, custom_keys })
    });
    const data = await res.json();
    if (res.ok) {
      showToast(data.message, 'success');
      closeModal('modal-bulk-keys');
      loadAdminKeys();
      loadStoreProducts();
    } else {
      showToast(data.error || 'Failed to generate keys', 'error');
    }
  } catch (err) {
    showToast('Network error.', 'error');
  }
}

async function deleteAdminKey(keyId) {
  if (!confirm('Are you sure you want to delete this license key from database?')) return;
  try {
    const res = await fetch(`/api/admin/keys/${keyId}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok) {
      showToast(data.message, 'success');
      loadAdminKeys();
    } else {
      showToast(data.error, 'error');
    }
  } catch (err) {
    showToast('Network error.', 'error');
  }
}

// ADMIN PRICING & PRODUCTS
async function loadAdminProducts() {
  try {
    const res = await fetch('/api/products');
    const data = await res.json();
    adminProductsData = data.products || [];
    renderAdminProducts();
  } catch (err) {
    showToast('Failed to load products.', 'error');
  }
}

function renderAdminProducts() {
  const tbody = document.getElementById('admin-products-table-body');
  tbody.innerHTML = '';

  adminProductsData.forEach(p => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>#${p.id}</td>
      <td style="font-weight: 600; color: #fff;">${p.name}</td>
      <td><span class="badge ${p.category.toLowerCase() === 'external' ? 'badge-purchased' : 'badge-unused'}">${p.category}</span></td>
      <td>${p.duration}</td>
      <td style="color: var(--emerald-success); font-family: var(--font-mono); font-weight: 700;">$${p.price.toFixed(2)}</td>
      <td><strong>${p.stock_count}</strong> keys</td>
      <td><span class="badge badge-active">${p.status}</span></td>
      <td>
        <div style="display: flex; gap: 8px;">
          <button class="btn btn-secondary btn-sm" onclick="editProductModal(${p.id})">
            <i class="fa-solid fa-pen-to-square"></i> Edit
          </button>
          <button class="btn btn-sm btn-secondary" onclick="deleteProduct(${p.id})" style="color: var(--crimson-danger)">
            <i class="fa-solid fa-trash"></i>
          </button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function openAddProductModal() {
  document.getElementById('product-modal-title').innerText = 'Add New Software Product';
  document.getElementById('prod-form-id').value = '';
  document.getElementById('prod-form-name').value = '';
  document.getElementById('prod-form-price').value = '';
  document.getElementById('prod-form-desc').value = '';
  openModal('modal-product');
}

function editProductModal(prodId) {
  const prod = adminProductsData.find(p => p.id === prodId);
  if (!prod) return;

  document.getElementById('product-modal-title').innerText = 'Edit Software Product';
  document.getElementById('prod-form-id').value = prod.id;
  document.getElementById('prod-form-name').value = prod.name;
  document.getElementById('prod-form-category').value = prod.category;
  document.getElementById('prod-form-duration').value = prod.duration;
  document.getElementById('prod-form-price').value = prod.price;
  document.getElementById('prod-form-desc').value = prod.description || '';
  openModal('modal-product');
}

async function submitProductForm(e) {
  e.preventDefault();
  const prodId = document.getElementById('prod-form-id').value;
  const name = document.getElementById('prod-form-name').value;
  const category = document.getElementById('prod-form-category').value;
  const duration = document.getElementById('prod-form-duration').value;
  const price = parseFloat(document.getElementById('prod-form-price').value);
  const description = document.getElementById('prod-form-desc').value;

  const url = prodId ? `/api/products/${prodId}` : '/api/products';
  const method = prodId ? 'PUT' : 'POST';

  try {
    const res = await fetch(url, {
      method: method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, category, duration, price, description })
    });
    const data = await res.json();
    if (res.ok) {
      showToast(data.message, 'success');
      closeModal('modal-product');
      loadAdminProducts();
      loadStoreProducts();
    } else {
      showToast(data.error || 'Failed to save product', 'error');
    }
  } catch (err) {
    showToast('Network error.', 'error');
  }
}

async function deleteProduct(prodId) {
  if (!confirm('Are you sure you want to delete this product and associated keys?')) return;
  try {
    const res = await fetch(`/api/products/${prodId}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok) {
      showToast(data.message, 'success');
      loadAdminProducts();
      loadStoreProducts();
    } else {
      showToast(data.error, 'error');
    }
  } catch (err) {
    showToast('Network error.', 'error');
  }
}

function openDepositModal() {
  openModal('modal-deposit');
}

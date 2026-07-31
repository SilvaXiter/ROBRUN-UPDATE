import os
from flask import Flask, request, jsonify, render_template, send_from_directory, session
from database import get_db, init_db, hash_password, generate_key_code, duration_to_days, APP_SECRET

app = Flask(__name__, static_folder='static', template_folder='.')
app.secret_key = 'silva_xiter_reseller_super_secret_jwt_key_2026'

# Ensure DB is initialized
init_db()

# Integration Helper: Sync license key directly into f:\Python\my Auth system if available
def sync_key_to_my_auth(key_code, duration_days, is_lifetime=False):
    try:
        import sys
        my_auth_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'my Auth'))
        if my_auth_dir not in sys.path:
            sys.path.insert(0, my_auth_dir)
        
        from database import SessionLocal, LicenseKey as AuthLicenseKey, Application as AuthApp
        db = SessionLocal()
        try:
            target_app = db.query(AuthApp).filter(AuthApp.secret == APP_SECRET).first()
            if not target_app:
                # If target app with secret doesn't exist yet, create it automatically
                target_app = AuthApp(
                    name="Silva Xiter Internal",
                    secret=APP_SECRET,
                    app_version="1.0",
                    is_maintenance=False,
                    is_hwid_enabled=True,
                    owner_username="admin"
                )
                db.add(target_app)
                db.commit()
                db.refresh(target_app)

            # Check if key already registered
            existing = db.query(AuthLicenseKey).filter(AuthLicenseKey.key == key_code).first()
            if not existing:
                auth_key = AuthLicenseKey(
                    key=key_code,
                    duration_days=duration_days,
                    is_lifetime=is_lifetime,
                    allowed_tabs="Aimbot,Visuals,Misc",
                    is_used=False,
                    created_by="reseller_dashboard",
                    app_id=target_app.id
                )
                db.add(auth_key)
                db.commit()
                print(f"[AUTH INTEGRATION] Key {key_code} ({duration_days} days) successfully synced to Auth app '{target_app.name}'!")
        finally:
            db.close()
    except Exception as e:
        print(f"[AUTH INTEGRATION WARNING] Key sync note: {e}")


def get_current_user():
    if 'user_id' not in session:
        return None
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT id, username, email, role, balance, status, created_at FROM users WHERE id = ?", (session['user_id'],))
    user = cursor.fetchone()
    conn.close()
    if user and user['status'] != 'active':
        session.clear()
        return None
    return dict(user) if user else None

def admin_required(f):
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if not user or user['role'] != 'admin':
            return jsonify({'error': 'Unauthorized. Admin access required.'}), 403
        return f(*args, **kwargs)
    wrapper.__name__ = f.__name__
    return wrapper

# Routes
@app.route('/')
def index():
    return send_from_directory('.', 'index.html')

# --- AUTH ENDPOINTS ---
@app.route('/api/auth/me', methods=['GET'])
def auth_me():
    user = get_current_user()
    if user:
        return jsonify({'logged_in': True, 'user': user})
    return jsonify({'logged_in': False, 'user': None})

@app.route('/api/auth/register', methods=['POST'])
def auth_register():
    data = request.json or {}
    username = data.get('username', '').strip()
    email = data.get('email', '').strip()
    password = data.get('password', '').strip()

    if not username or not email or not password:
        return jsonify({'error': 'All fields are required.'}), 400

    if len(username) < 3:
        return jsonify({'error': 'Username must be at least 3 characters.'}), 400

    if len(password) < 6:
        return jsonify({'error': 'Password must be at least 6 characters.'}), 400

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT id FROM users WHERE username = ?", (username,))
    if cursor.fetchone():
        conn.close()
        return jsonify({'error': 'Username is already taken.'}), 400

    hashed = hash_password(password)
    # Give new resellers $100 starting bonus balance for testing!
    initial_balance = 100.00

    try:
        cursor.execute(
            "INSERT INTO users (username, email, password, role, balance) VALUES (?, ?, ?, 'reseller', ?)",
            (username, email, hashed, initial_balance)
        )
        user_id = cursor.lastrowid
        conn.commit()
        session['user_id'] = user_id

        # Return registered user info
        cursor.execute("SELECT id, username, email, role, balance, status, created_at FROM users WHERE id = ?", (user_id,))
        user = dict(cursor.fetchone())
        conn.close()

        return jsonify({'message': 'Registration successful!', 'user': user}), 201
    except Exception as e:
        conn.close()
        return jsonify({'error': str(e)}), 500

@app.route('/api/auth/login', methods=['POST'])
def auth_login():
    data = request.json or {}
    username = data.get('username', '').strip()
    password = data.get('password', '').strip()

    if not username or not password:
        return jsonify({'error': 'Username and password are required.'}), 400

    hashed = hash_password(password)
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT id, username, email, role, balance, status FROM users WHERE username = ? AND password = ?", (username, hashed))
    user = cursor.fetchone()
    conn.close()

    if not user:
        return jsonify({'error': 'Invalid username or password.'}), 401

    if user['status'] != 'active':
        return jsonify({'error': 'Account is suspended or deactivated. Contact Admin.'}), 403

    session['user_id'] = user['id']
    return jsonify({'message': 'Login successful!', 'user': dict(user)})

@app.route('/api/auth/logout', methods=['POST'])
def auth_logout():
    session.clear()
    return jsonify({'message': 'Logged out successfully.'})

# --- PRODUCTS ENDPOINTS ---
@app.route('/api/products', methods=['GET'])
def get_products():
    conn = get_db()
    cursor = conn.cursor()
    
    # Query products along with stock count of unused keys
    cursor.execute('''
        SELECT p.*, 
               (SELECT COUNT(*) FROM license_keys l WHERE l.product_id = p.id AND l.status = 'unused') as stock_count
        FROM products p
        ORDER BY p.category ASC, p.price ASC
    ''')
    products = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return jsonify({'products': products})

@app.route('/api/products', methods=['POST'])
@admin_required
def create_product():
    data = request.json or {}
    name = data.get('name', '').strip()
    category = data.get('category', 'External').strip()
    duration = data.get('duration', '1 Week').strip()
    price = float(data.get('price', 0.0))
    description = data.get('description', '').strip()

    if not name or price <= 0:
        return jsonify({'error': 'Product name and valid price are required.'}), 400

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        "INSERT INTO products (name, category, duration, price, description) VALUES (?, ?, ?, ?, ?)",
        (name, category, duration, price, description)
    )
    product_id = cursor.lastrowid
    conn.commit()

    # Generate initial 5 keys for newly created product
    for _ in range(5):
        key = generate_key_code(category, duration)
        cursor.execute("INSERT INTO license_keys (product_id, key_code, status) VALUES (?, ?, 'unused')", (product_id, key))
    conn.commit()
    conn.close()

    return jsonify({'message': 'Product created successfully!', 'product_id': product_id}), 201

@app.route('/api/products/<int:prod_id>', methods=['PUT'])
@admin_required
def update_product(prod_id):
    data = request.json or {}
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT id FROM products WHERE id = ?", (prod_id,))
    if not cursor.fetchone():
        conn.close()
        return jsonify({'error': 'Product not found.'}), 404

    name = data.get('name')
    price = data.get('price')
    description = data.get('description')
    status = data.get('status')

    cursor.execute('''
        UPDATE products 
        SET name = COALESCE(?, name),
            price = COALESCE(?, price),
            description = COALESCE(?, description),
            status = COALESCE(?, status)
        WHERE id = ?
    ''', (name, price, description, status, prod_id))
    conn.commit()
    conn.close()
    return jsonify({'message': 'Product updated successfully.'})

@app.route('/api/products/<int:prod_id>', methods=['DELETE'])
@admin_required
def delete_product(prod_id):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM license_keys WHERE product_id = ?", (prod_id,))
    cursor.execute("DELETE FROM products WHERE id = ?", (prod_id,))
    conn.commit()
    conn.close()
    return jsonify({'message': 'Product deleted successfully.'})

# --- RESELLER KEY PURCHASING ENDPOINTS ---
@app.route('/api/keys/buy', methods=['POST'])
def buy_key():
    user = get_current_user()
    if not user:
        return jsonify({'error': 'Authentication required.'}), 401

    data = request.json or {}
    product_id = data.get('product_id')
    quantity = int(data.get('quantity', 1))

    if not product_id or quantity < 1:
        return jsonify({'error': 'Invalid product or quantity.'}), 400

    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("SELECT id, name, price FROM products WHERE id = ? AND status = 'active'", (product_id,))
    product = cursor.fetchone()
    if not product:
        conn.close()
        return jsonify({'error': 'Product unavailable or inactive.'}), 404

    total_cost = product['price'] * quantity

    # Check user balance
    cursor.execute("SELECT balance FROM users WHERE id = ?", (user['id'],))
    user_rec = cursor.fetchone()
    current_balance = user_rec['balance']

    if current_balance < total_cost:
        conn.close()
        return jsonify({'error': f'Insufficient balance! Total is ${total_cost:.2f}, but your balance is ${current_balance:.2f}.'}), 400

    # Get available unused keys
    cursor.execute(
        "SELECT id, key_code FROM license_keys WHERE product_id = ? AND status = 'unused' LIMIT ?",
        (product_id, quantity)
    )
    available_keys = cursor.fetchall()

    if len(available_keys) < quantity:
        conn.close()
        return jsonify({'error': f'Stock low! Only {len(available_keys)} keys available.'}), 400

    purchased_key_codes = []
    new_balance = current_balance - total_cost

    # Update user balance
    cursor.execute("UPDATE users SET balance = ? WHERE id = ?", (new_balance, user['id']))

    for k in available_keys:
        key_id = k['id']
        key_code = k['key_code']
        purchased_key_codes.append(key_code)

        # Mark key as purchased
        cursor.execute(
            "UPDATE license_keys SET status = 'purchased', reseller_id = ?, purchased_at = CURRENT_TIMESTAMP WHERE id = ?",
            (user['id'], key_id)
        )

        # Record transaction
        cursor.execute(
            "INSERT INTO transactions (user_id, product_id, key_id, amount, type, description) VALUES (?, ?, ?, ?, 'purchase', ?)",
            (user['id'], product_id, key_id, product['price'], f"Purchased 1x {product['name']} key")
        )

    conn.commit()
    conn.close()

    return jsonify({
        'message': f'Successfully purchased {quantity} key(s)!',
        'keys': purchased_key_codes,
        'new_balance': new_balance
    })

@app.route('/api/keys/my', methods=['GET'])
def get_my_keys():
    user = get_current_user()
    if not user:
        return jsonify({'error': 'Authentication required.'}), 401

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('''
        SELECT l.id, l.key_code, l.status, l.purchased_at, p.name as product_name, p.category, p.duration, p.price
        FROM license_keys l
        JOIN products p ON l.product_id = p.id
        WHERE l.reseller_id = ?
        ORDER BY l.purchased_at DESC
    ''', (user['id'],))
    keys = [dict(row) for row in cursor.fetchall()]
    conn.close()

    return jsonify({'keys': keys})

# --- ADMIN ENDPOINTS ---
@app.route('/api/admin/stats', methods=['GET'])
@admin_required
def admin_stats():
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("SELECT COUNT(*) FROM users WHERE role = 'reseller'")
    total_resellers = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM license_keys WHERE status = 'purchased'")
    total_keys_sold = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM license_keys WHERE status = 'unused'")
    total_keys_available = cursor.fetchone()[0]

    cursor.execute("SELECT COALESCE(SUM(amount), 0.0) FROM transactions WHERE type = 'purchase'")
    total_revenue = cursor.fetchone()[0]

    cursor.execute('''
        SELECT t.id, u.username, t.amount, t.description, t.created_at
        FROM transactions t
        JOIN users u ON t.user_id = u.id
        ORDER BY t.created_at DESC
        LIMIT 10
    ''')
    recent_transactions = [dict(row) for row in cursor.fetchall()]

    conn.close()
    return jsonify({
        'total_resellers': total_resellers,
        'total_keys_sold': total_keys_sold,
        'total_keys_available': total_keys_available,
        'total_revenue': total_revenue,
        'recent_transactions': recent_transactions
    })

@app.route('/api/admin/users', methods=['GET'])
@admin_required
def get_all_users():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT id, username, email, role, balance, status, created_at FROM users ORDER BY created_at DESC")
    users = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return jsonify({'users': users})

@app.route('/api/admin/users/<int:u_id>/balance', methods=['PUT'])
@admin_required
def update_user_balance(u_id):
    data = request.json or {}
    amount = float(data.get('amount', 0.0))
    action = data.get('action', 'add') # 'add' or 'set'

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT balance, username FROM users WHERE id = ?", (u_id,))
    u = cursor.fetchone()
    if not u:
        conn.close()
        return jsonify({'error': 'User not found.'}), 404

    if action == 'add':
        new_bal = u['balance'] + amount
    else:
        new_bal = amount

    cursor.execute("UPDATE users SET balance = ? WHERE id = ?", (new_bal, u_id))
    cursor.execute(
        "INSERT INTO transactions (user_id, amount, type, description) VALUES (?, ?, 'topup', ?)",
        (u_id, amount, f"Admin updated balance ({action}): ${amount:.2f}")
    )
    conn.commit()
    conn.close()
    return jsonify({'message': f"Updated balance for {u['username']} to ${new_bal:.2f}", 'new_balance': new_bal})

@app.route('/api/admin/users/<int:u_id>/status', methods=['PUT'])
@admin_required
def update_user_status(u_id):
    data = request.json or {}
    new_status = data.get('status', 'active') # 'active' or 'suspended'

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("UPDATE users SET status = ? WHERE id = ?", (new_status, u_id))
    conn.commit()
    conn.close()
    return jsonify({'message': f'User status updated to {new_status}.'})

@app.route('/api/admin/keys', methods=['GET'])
@admin_required
def get_all_keys_admin():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('''
        SELECT l.id, l.key_code, l.status, l.purchased_at, l.created_at, 
               p.name as product_name, p.category, p.duration, p.price,
               u.username as reseller_name
        FROM license_keys l
        JOIN products p ON l.product_id = p.id
        LEFT JOIN users u ON l.reseller_id = u.id
        ORDER BY l.created_at DESC
    ''')
    keys = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return jsonify({'keys': keys})

@app.route('/api/admin/keys/generate', methods=['POST'])
@admin_required
def generate_keys_admin():
    data = request.json or {}
    product_id = data.get('product_id')
    count = int(data.get('count', 5))
    custom_keys_text = data.get('custom_keys', '') # Optional custom keys pasted by admin

    if not product_id or count < 1:
        return jsonify({'error': 'Product ID and count >= 1 required.'}), 400

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT category, duration FROM products WHERE id = ?", (product_id,))
    prod = cursor.fetchone()
    if not prod:
        conn.close()
        return jsonify({'error': 'Product not found.'}), 404

    added_keys = []
    days = duration_to_days(prod['duration'])
    is_lifetime = 'lifetime' in prod['duration'].lower()

    if custom_keys_text.strip():
        # Parse custom line-by-line keys
        raw_keys = [k.strip() for k in custom_keys_text.split('\n') if k.strip()]
        for k_code in raw_keys:
            try:
                cursor.execute("INSERT INTO license_keys (product_id, key_code, status) VALUES (?, ?, 'unused')", (product_id, k_code))
                added_keys.append(k_code)
                sync_key_to_my_auth(k_code, days, is_lifetime)
            except sqlite3.IntegrityError:
                pass # Skip duplicate key
    else:
        # Auto generate keys
        for _ in range(count):
            k_code = generate_key_code(prod['category'], prod['duration'])
            cursor.execute("INSERT INTO license_keys (product_id, key_code, status) VALUES (?, ?, 'unused')", (product_id, k_code))
            added_keys.append(k_code)
            sync_key_to_my_auth(k_code, days, is_lifetime)

    conn.commit()
    conn.close()
    return jsonify({'message': f'Successfully generated/added {len(added_keys)} keys!', 'keys': added_keys})

@app.route('/api/admin/keys/<int:k_id>', methods=['DELETE'])
@admin_required
def delete_key_admin(k_id):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM license_keys WHERE id = ?", (k_id,))
    conn.commit()
    conn.close()
    return jsonify({'message': 'License key deleted.'})

if __name__ == '__main__':
    print("Starting Silva Xiter Reselling Dashboard Server on http://127.0.0.1:5000")
    app.run(host='127.0.0.1', port=5000, debug=True)

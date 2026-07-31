import sqlite3
import os
import random
import string
import hashlib

DB_PATH = os.path.join(os.path.dirname(__file__), 'silva_reseller.db')

def hash_password(password):
    return hashlib.sha256(password.encode('utf-8')).hexdigest()

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

APP_SECRET = "silva_app_4969f6bca4534bf3"

def duration_to_days(duration):
    dur = duration.lower().strip()
    if '1 week' in dur:
        return 7
    elif '2 week' in dur:
        return 14
    elif '1 month' in dur:
        return 30
    elif '3 month' in dur:
        return 90
    elif '1 year' in dur:
        return 365
    elif 'lifetime' in dur:
        return 36500
    return 7

def generate_key_code(category, duration):
    cat_code = "EXT" if category.lower() == "external" else "INT"
    dur_code = duration.replace(" ", "").upper()[:4]
    rand_str = ''.join(random.choices(string.ascii_uppercase + string.digits, k=16))
    formatted = f"SILVA-{cat_code}-{dur_code}-{rand_str[:4]}-{rand_str[4:8]}-{rand_str[8:12]}-{rand_str[12:16]}"
    return formatted

def init_db():
    conn = get_db()
    cursor = conn.cursor()

    # Users Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        email TEXT NOT NULL,
        password TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'reseller',
        balance REAL DEFAULT 100.00,
        status TEXT DEFAULT 'active',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
    ''')

    # Products Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        duration TEXT NOT NULL,
        price REAL NOT NULL,
        description TEXT,
        status TEXT DEFAULT 'active',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
    ''')

    # License Keys Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS license_keys (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL,
        key_code TEXT UNIQUE NOT NULL,
        status TEXT DEFAULT 'unused',
        reseller_id INTEGER,
        purchased_at DATETIME,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(product_id) REFERENCES products(id),
        FOREIGN KEY(reseller_id) REFERENCES users(id)
    )
    ''')

    # Transactions Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        product_id INTEGER,
        key_id INTEGER,
        amount REAL NOT NULL,
        type TEXT NOT NULL,
        description TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id)
    )
    ''')

    conn.commit()

    # Seed Default Users if empty
    cursor.execute("SELECT COUNT(*) FROM users")
    if cursor.fetchone()[0] == 0:
        cursor.execute(
            "INSERT INTO users (username, email, password, role, balance) VALUES (?, ?, ?, ?, ?)",
            ("admin", "admin@silvaxiter.com", hash_password("admin123"), "admin", 99999.00)
        )
        cursor.execute(
            "INSERT INTO users (username, email, password, role, balance) VALUES (?, ?, ?, ?, ?)",
            ("reseller", "reseller@silvaxiter.com", hash_password("reseller123"), "reseller", 250.00)
        )
        conn.commit()

    # Seed Products if empty
    cursor.execute("SELECT COUNT(*) FROM products")
    if cursor.fetchone()[0] == 0:
        default_products = [
            # External
            ("External - 1 Week", "External", "1 Week", 0.74, "External Software - 1 Week Access Key"),
            ("External - 2 Weeks", "External", "2 Weeks", 1.49, "External Software - 2 Weeks Access Key"),
            ("External - 1 Month", "External", "1 Month", 2.98, "External Software - 1 Month Access Key"),
            ("External - 3 Months", "External", "3 Months", 4.46, "External Software - 3 Months Access Key"),
            ("External - 1 Year", "External", "1 Year", 5.95, "External Software - 1 Year Access Key"),
            ("External - Lifetime", "External", "Lifetime", 7.45, "External Software - Lifetime Unlimited Key"),
            # Internal
            ("Internal - 1 Week", "Internal", "1 Week", 1.20, "Internal Software - 1 Week Access Key"),
            ("Internal - 2 Weeks", "Internal", "2 Weeks", 2.40, "Internal Software - 2 Weeks Access Key"),
            ("Internal - 1 Month", "Internal", "1 Month", 4.50, "Internal Software - 1 Month Access Key"),
            ("Internal - 3 Months", "Internal", "3 Months", 6.45, "Internal Software - 3 Months Access Key"),
            ("Internal - 1 Year", "Internal", "1 Year", 10.00, "Internal Software - 1 Year Access Key"),
        ]

        for p in default_products:
            cursor.execute(
                "INSERT INTO products (name, category, duration, price, description) VALUES (?, ?, ?, ?, ?)",
                p
            )
        conn.commit()

        # Seed sample keys for each product
        cursor.execute("SELECT id, category, duration FROM products")
        products = cursor.fetchall()
        for prod in products:
            p_id, p_cat, p_dur = prod['id'], prod['category'], prod['duration']
            # Generate 5 unused keys for each product
            for _ in range(5):
                key = generate_key_code(p_cat, p_dur)
                cursor.execute(
                    "INSERT INTO license_keys (product_id, key_code, status) VALUES (?, ?, 'unused')",
                    (p_id, key)
                )
        conn.commit()
    else:
        # Format existing product names to add clear ' - ' separator if missing
        cursor.execute("UPDATE products SET name = category || ' - ' || duration WHERE name NOT LIKE '% - %'")
        conn.commit()

    conn.close()

if __name__ == '__main__':
    init_db()
    print("Database initialized successfully!")

-- ============================================================
-- UNIVERSITY FOOD ORDERING PLATFORM - DATABASE SCHEMA
-- Database: PostgreSQL
-- Currency: GH₵ (Ghana Cedis)
-- Timezone: Africa/Accra (GMT)
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- DROP TABLES (for clean reset during development)
-- ============================================================
DROP TABLE IF EXISTS user_badges CASCADE;
DROP TABLE IF EXISTS badges CASCADE;
DROP TABLE IF EXISTS audit_logs CASCADE;
DROP TABLE IF EXISTS disputes CASCADE;
DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS spending_records CASCADE;
DROP TABLE IF EXISTS budget CASCADE;
DROP TABLE IF EXISTS favorites CASCADE;
DROP TABLE IF EXISTS ratings_reviews CASCADE;
DROP TABLE IF EXISTS order_items CASCADE;
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS cart_items CASCADE;
DROP TABLE IF EXISTS carts CASCADE;
DROP TABLE IF EXISTS menu_item_sizes CASCADE;
DROP TABLE IF EXISTS menu_items CASCADE;
DROP TABLE IF EXISTS categories CASCADE;
DROP TABLE IF EXISTS operating_hours CASCADE;
DROP TABLE IF EXISTS system_settings CASCADE;
DROP TABLE IF EXISTS vendor_applications CASCADE;
DROP TABLE IF EXISTS admins CASCADE;
DROP TABLE IF EXISTS vendors CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS session CASCADE;

-- ============================================================
-- SESSION TABLE (connect-pg-simple)
-- ============================================================
CREATE TABLE session (
    sid VARCHAR NOT NULL COLLATE "default",
    sess JSON NOT NULL,
    expire TIMESTAMP(6) NOT NULL,
    CONSTRAINT session_pkey PRIMARY KEY (sid)
);

CREATE INDEX IF NOT EXISTS IDX_session_expire ON session (expire);

-- ============================================================
-- USERS TABLE (Students / Buyers)
-- ============================================================
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_code VARCHAR(10) UNIQUE NOT NULL,   -- e.g. USR-000001
    first_name VARCHAR(50) NOT NULL,
    last_name VARCHAR(50) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    phone VARCHAR(20) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    profile_picture VARCHAR(255) DEFAULT NULL,
    role VARCHAR(10) DEFAULT 'buyer' CHECK (role = 'buyer'),
    is_active BOOLEAN DEFAULT TRUE,
    is_banned BOOLEAN DEFAULT FALSE,
    ban_reason TEXT DEFAULT NULL,
    terms_agreed BOOLEAN DEFAULT FALSE,
    terms_agreed_at TIMESTAMP DEFAULT NULL,
    terms_version VARCHAR(10) DEFAULT '1.0',
    consent_ip VARCHAR(45) DEFAULT NULL,
    email_verified BOOLEAN DEFAULT FALSE,
    last_login TIMESTAMP DEFAULT NULL,
    login_attempts INTEGER DEFAULT 0,
    locked_until TIMESTAMP DEFAULT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- VENDORS TABLE
-- ============================================================
CREATE TABLE vendors (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    vendor_code VARCHAR(10) UNIQUE NOT NULL,  -- e.g. VND-000001
    business_name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    phone VARCHAR(20) NOT NULL,
    location_on_campus VARCHAR(150) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    logo VARCHAR(255) DEFAULT NULL,
    business_reg_number VARCHAR(100) DEFAULT NULL,
    id_document VARCHAR(255) DEFAULT NULL,    -- uploaded ID file path
    role VARCHAR(10) DEFAULT 'vendor' CHECK (role = 'vendor'),
    is_active BOOLEAN DEFAULT FALSE,          -- activated after admin approval
    is_open BOOLEAN DEFAULT FALSE,            -- vendor toggles open/closed
    is_banned BOOLEAN DEFAULT FALSE,
    ban_reason TEXT DEFAULT NULL,
    approval_status VARCHAR(20) DEFAULT 'pending'
        CHECK (approval_status IN ('pending', 'approved', 'rejected')),
    rejection_reason TEXT DEFAULT NULL,
    approved_at TIMESTAMP DEFAULT NULL,
    approved_by UUID DEFAULT NULL,            -- admin id
    is_verified BOOLEAN DEFAULT FALSE,        -- verification badge
    terms_agreed BOOLEAN DEFAULT FALSE,
    terms_agreed_at TIMESTAMP DEFAULT NULL,
    terms_version VARCHAR(10) DEFAULT '1.0',
    consent_ip VARCHAR(45) DEFAULT NULL,
    average_rating NUMERIC(3,2) DEFAULT 0.00,
    total_ratings INTEGER DEFAULT 0,
    total_orders INTEGER DEFAULT 0,
    prep_time_minutes INTEGER DEFAULT 15,     -- average prep time
    last_login TIMESTAMP DEFAULT NULL,
    login_attempts INTEGER DEFAULT 0,
    locked_until TIMESTAMP DEFAULT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- ADMINS TABLE
-- ============================================================
CREATE TABLE admins (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    admin_code VARCHAR(10) UNIQUE NOT NULL,   -- e.g. ADM-000001
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    profile_picture VARCHAR(255) DEFAULT NULL,
    full_name VARCHAR(100) NOT NULL,
    role VARCHAR(20) DEFAULT 'admin'
        CHECK (role IN ('super_admin', 'admin', 'support', 'viewer')),
    is_active BOOLEAN DEFAULT TRUE,
    last_login TIMESTAMP DEFAULT NULL,
    login_attempts INTEGER DEFAULT 0,
    locked_until TIMESTAMP DEFAULT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- VENDOR APPLICATIONS TABLE
-- (stores application details before vendor account is created)
-- ============================================================
CREATE TABLE vendor_applications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    application_code VARCHAR(15) UNIQUE NOT NULL,
    business_name VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    location_on_campus VARCHAR(150) NOT NULL,
    business_reg_number VARCHAR(100) DEFAULT NULL,
    id_document VARCHAR(255) DEFAULT NULL,
    logo VARCHAR(255) DEFAULT NULL,
    status VARCHAR(20) DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected')),
    rejection_reason TEXT DEFAULT NULL,
    reviewed_by UUID DEFAULT NULL,
    reviewed_at TIMESTAMP DEFAULT NULL,
    submitted_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- CATEGORIES TABLE
-- ============================================================
CREATE TABLE categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) UNIQUE NOT NULL,        -- Food, Beverages, Snacks, etc.
    icon VARCHAR(50) DEFAULT NULL,           -- Font Awesome class
    display_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Insert default categories
INSERT INTO categories (name, icon, display_order) VALUES
    ('Food', 'fa-utensils', 1),
    ('Beverages', 'fa-coffee', 2),
    ('Snacks', 'fa-cookie-bite', 3),
    ('Desserts', 'fa-ice-cream', 4),
    ('Breakfast', 'fa-sun', 5),
    ('Lunch', 'fa-drumstick-bite', 6),
    ('Dinner', 'fa-moon', 7),
    ('Combo Meals', 'fa-box-open', 8);

-- ============================================================
-- MENU ITEMS TABLE
-- ============================================================
CREATE TABLE menu_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    item_code VARCHAR(15) UNIQUE NOT NULL,   -- e.g. ITM-000001
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT DEFAULT NULL,
    image VARCHAR(255) DEFAULT NULL,
    base_price NUMERIC(10,2) NOT NULL,       -- price of default/small size
    has_sizes BOOLEAN DEFAULT FALSE,         -- whether item has size options
    is_available BOOLEAN DEFAULT TRUE,
    is_deleted BOOLEAN DEFAULT FALSE,        -- soft delete flag
    stock_count INTEGER DEFAULT NULL,        -- NULL means unlimited
    average_rating NUMERIC(3,2) DEFAULT 0.00,
    total_ratings INTEGER DEFAULT 0,
    total_orders INTEGER DEFAULT 0,
    prep_time_minutes INTEGER DEFAULT 10,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- MENU ITEM SIZES TABLE
-- ============================================================
CREATE TABLE menu_item_sizes (
    id SERIAL PRIMARY KEY,
    menu_item_id UUID NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    size_name VARCHAR(20) NOT NULL           -- Small, Medium, Large
        CHECK (size_name IN ('Small', 'Medium', 'Large')),
    price NUMERIC(10,2) NOT NULL,
    is_available BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- CARTS TABLE
-- (one cart per user per vendor)
-- ============================================================
CREATE TABLE carts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(user_id, vendor_id)               -- one cart per vendor per user
);

-- ============================================================
-- CART ITEMS TABLE
-- ============================================================
CREATE TABLE cart_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    cart_id UUID NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
    menu_item_id UUID NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    size_id INTEGER REFERENCES menu_item_sizes(id) ON DELETE SET NULL,
    size_name VARCHAR(20) DEFAULT NULL,      -- snapshot at time of adding
    quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit_price NUMERIC(10,2) NOT NULL,       -- snapshot at time of adding
    special_instructions TEXT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- ORDERS TABLE
-- ============================================================
CREATE TABLE orders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_code VARCHAR(15) UNIQUE NOT NULL,  -- e.g. ORD-20240101-0001
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE RESTRICT,
    status VARCHAR(20) DEFAULT 'pending'
        CHECK (status IN ('pending', 'preparing', 'ready', 'completed', 'cancelled')),
    order_type VARCHAR(20) DEFAULT 'immediate'
        CHECK (order_type IN ('immediate', 'scheduled')),
    scheduled_pickup_time TIMESTAMP DEFAULT NULL,
    estimated_pickup_time TIMESTAMP DEFAULT NULL,
    actual_pickup_time TIMESTAMP DEFAULT NULL,
    subtotal NUMERIC(10,2) NOT NULL,
    total_amount NUMERIC(10,2) NOT NULL,
    payment_status VARCHAR(20) DEFAULT 'pending'
        CHECK (payment_status IN ('pending', 'paid')),
    payment_method VARCHAR(20) DEFAULT 'pay_at_pickup',
    special_instructions TEXT DEFAULT NULL,
    cancellation_reason TEXT DEFAULT NULL,
    cancelled_at TIMESTAMP DEFAULT NULL,
    cancelled_by VARCHAR(20) DEFAULT NULL    -- 'user', 'vendor', 'admin'
        CHECK (cancelled_by IN ('user', 'vendor', 'admin', NULL)),
    is_rated BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- ORDER ITEMS TABLE
-- ============================================================
CREATE TABLE order_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    menu_item_id UUID NOT NULL REFERENCES menu_items(id) ON DELETE RESTRICT,
    item_name VARCHAR(100) NOT NULL,         -- snapshot
    size_name VARCHAR(20) DEFAULT NULL,      -- snapshot
    quantity INTEGER NOT NULL,
    unit_price NUMERIC(10,2) NOT NULL,       -- snapshot
    subtotal NUMERIC(10,2) NOT NULL,         -- quantity * unit_price
    special_instructions TEXT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- RATINGS AND REVIEWS TABLE
-- ============================================================
CREATE TABLE ratings_reviews (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    menu_item_id UUID REFERENCES menu_items(id) ON DELETE SET NULL,
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    review TEXT DEFAULT NULL,
    is_helpful_count INTEGER DEFAULT 0,
    is_edited BOOLEAN DEFAULT FALSE,
    edited_at TIMESTAMP DEFAULT NULL,
    is_deleted BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(order_id, user_id, menu_item_id)  -- one review per item per order
);

-- ============================================================
-- NOTIFICATIONS TABLE
-- ============================================================
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    recipient_id UUID NOT NULL,              -- user, vendor, or admin id
    recipient_type VARCHAR(10) NOT NULL
        CHECK (recipient_type IN ('user', 'vendor', 'admin')),
    type VARCHAR(50) NOT NULL,
        -- 'order_placed', 'order_preparing', 'order_ready',
        -- 'order_completed', 'order_cancelled',
        -- 'vendor_approved', 'vendor_rejected',
        -- 'low_stock', 'new_review', 'account_banned',
        -- 'password_reset', 'badge_earned'
    title VARCHAR(100) NOT NULL,
    message TEXT NOT NULL,
    related_id UUID DEFAULT NULL,            -- order_id, vendor_id, etc.
    related_type VARCHAR(20) DEFAULT NULL,   -- 'order', 'vendor', 'badge'
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- BUDGET TABLE
-- ============================================================
CREATE TABLE budget (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    budget_type VARCHAR(10) DEFAULT 'weekly'
        CHECK (budget_type IN ('weekly', 'monthly')),
    amount NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    alert_threshold INTEGER DEFAULT 80       -- percentage (50-100)
        CHECK (alert_threshold >= 50 AND alert_threshold <= 100),
    rollover BOOLEAN DEFAULT FALSE,          -- carry unused budget to next period
    rollover_amount NUMERIC(10,2) DEFAULT 0.00,
    period_start DATE DEFAULT CURRENT_DATE,
    period_end DATE DEFAULT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- SPENDING RECORDS TABLE
-- (linked to orders for accurate tracking)
-- ============================================================
CREATE TABLE spending_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    amount NUMERIC(10,2) NOT NULL,
    spent_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- FAVORITES TABLE
-- ============================================================
CREATE TABLE favorites (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    menu_item_id UUID REFERENCES menu_items(id) ON DELETE CASCADE,
    vendor_id UUID REFERENCES vendors(id) ON DELETE CASCADE,
    type VARCHAR(10) NOT NULL
        CHECK (type IN ('item', 'vendor')),
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(user_id, menu_item_id),
    UNIQUE(user_id, vendor_id)
);

-- ============================================================
-- DISPUTES TABLE
-- ============================================================
CREATE TABLE disputes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    dispute_code VARCHAR(15) UNIQUE NOT NULL,
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE RESTRICT,
    type VARCHAR(30) NOT NULL
        CHECK (type IN (
            'wrong_order', 'unhygienic_food',
            'no_show_vendor', 'no_show_pickup',
            'overcharged', 'other'
        )),
    description TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'open'
        CHECK (status IN ('open', 'investigating', 'resolved', 'closed')),
    resolution TEXT DEFAULT NULL,
    resolved_by UUID DEFAULT NULL,           -- admin id
    resolved_at TIMESTAMP DEFAULT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- BADGES TABLE
-- ============================================================
CREATE TABLE badges (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) UNIQUE NOT NULL,
    description TEXT NOT NULL,
    icon VARCHAR(50) DEFAULT NULL,           -- Font Awesome class or emoji
    criteria_type VARCHAR(50) NOT NULL,
        -- 'first_order', 'review_left', 'helpful_review',
        -- 'big_spender', 'special_instructions',
        -- 'favorites_collector', 'schedule_master',
        -- 'three_meals_day', 'cart_abandoner',
        -- 'midnight_munchies', 'clean_plate_club',
        -- 'profile_picture'
    criteria_value INTEGER DEFAULT 1,        -- threshold for badge
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Insert default badges
INSERT INTO badges (name, description, icon, criteria_type, criteria_value) VALUES
    ('First Bite', 'Placed your very first order', '🍽️', 'first_order', 1),
    ('Reviewer Rank 1', 'Left a rating and review for an order', '⭐', 'review_left', 1),
    ('Critic''s Choice', 'Had a review marked as Helpful by 10 other users', '🏆', 'helpful_review', 10),
    ('Big Spender', 'Placed a single order exceeding GH₵50', '💰', 'big_spender', 50),
    ('Special Instructions', 'Added custom notes to an order 3 times', '📝', 'special_instructions', 3),
    ('The Collector', 'Saved 10 favorite items or vendors', '❤️', 'favorites_collector', 10),
    ('Schedule Master', 'Used the Schedule for Later feature to place an order', '📅', 'schedule_master', 1),
    ('The Unthinkable', 'Ordered breakfast, lunch, and dinner from same vendor in one day', '🌟', 'three_meals_day', 1),
    ('Cart Abandoner', 'Added items to cart, left, then returned within 1 hour to complete', '🛒', 'cart_abandoner', 1),
    ('Midnight Munchies', 'Placed an order between 12:00 AM and 3:00 AM', '🌙', 'midnight_munchies', 1),
    ('The Clean Plate Club', 'Rated every item in a multi-item order 5 stars', '✨', 'clean_plate_club', 1),
    ('Pixel Perfect', 'Uploaded a profile picture or avatar', '📸', 'profile_picture', 1);

-- ============================================================
-- USER BADGES TABLE
-- ============================================================
CREATE TABLE user_badges (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    badge_id INTEGER NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
    earned_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(user_id, badge_id)
);

-- ============================================================
-- AUDIT LOGS TABLE
-- ============================================================
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    admin_id UUID REFERENCES admins(id) ON DELETE SET NULL,
    admin_username VARCHAR(50) DEFAULT NULL,
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(50) DEFAULT NULL,    -- 'platform_settings', 'vendor', 'user'
    entity_id VARCHAR(100) DEFAULT NULL,
    old_value TEXT DEFAULT NULL,
    new_value TEXT DEFAULT NULL,
    ip_address VARCHAR(45) DEFAULT NULL,
    user_agent TEXT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- SYSTEM SETTINGS TABLE
-- ============================================================
CREATE TABLE system_settings (
    id SERIAL PRIMARY KEY,
    key VARCHAR(100) UNIQUE NOT NULL,
    value TEXT DEFAULT NULL,
    description TEXT DEFAULT NULL,
    updated_by UUID REFERENCES admins(id) ON DELETE SET NULL,
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Insert default system settings
INSERT INTO system_settings (key, value, description) VALUES
    ('platform_name', 'UniFood', 'Display name across site'),
    ('platform_tagline', 'Food for students, by students', 'Short slogan under logo'),
    ('platform_logo', NULL, 'Path to platform logo'),
    ('platform_logo_dark', NULL, 'Path to dark mode logo'),
    ('platform_favicon', NULL, 'Path to favicon'),
    ('primary_color', '#FF6B35', 'Brand primary color'),
    ('secondary_color', '#2EC4B6', 'Brand secondary color'),
    ('contact_email', 'support@unifood.edu.gh', 'Support contact email'),
    ('contact_phone', '+233 00 000 0000', 'Support phone number'),
    ('physical_address', 'Student Affairs Building', 'Physical office address'),
    ('footer_text', '© 2024 UniFood. All rights reserved.', 'Footer copyright text'),
    ('terms_version', '1.0', 'Current terms of service version'),
    ('platform_currency', 'GH₵', 'Platform currency symbol'),
    ('min_order_amount', '0', 'Minimum order amount'),
    ('order_cutoff_minutes', '30', 'Minutes before closing to stop orders'),
    ('pre_order_min_minutes', '15', 'Minimum minutes ahead for pre-orders'),
    ('max_file_size_mb', '5', 'Maximum upload file size in MB'),
    ('maintenance_mode', 'false', 'Put platform in maintenance mode');

-- ============================================================
-- OPERATING HOURS TABLE
-- ============================================================
CREATE TABLE operating_hours (
    id SERIAL PRIMARY KEY,
    day_of_week INTEGER NOT NULL             -- 0=Sunday, 1=Monday ... 6=Saturday
        CHECK (day_of_week >= 0 AND day_of_week <= 6),
    is_active BOOLEAN DEFAULT TRUE,
    opening_time TIME DEFAULT '07:00:00',
    closing_time TIME DEFAULT '22:00:00',
    updated_by UUID REFERENCES admins(id) ON DELETE SET NULL,
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(day_of_week)
);

-- Insert default operating hours (Mon-Fri open, Sat-Sun open)
INSERT INTO operating_hours (day_of_week, is_active, opening_time, closing_time) VALUES
    (0, TRUE, '08:00:00', '20:00:00'),       -- Sunday
    (1, TRUE, '07:00:00', '22:00:00'),       -- Monday
    (2, TRUE, '07:00:00', '22:00:00'),       -- Tuesday
    (3, TRUE, '07:00:00', '22:00:00'),       -- Wednesday
    (4, TRUE, '07:00:00', '22:00:00'),       -- Thursday
    (5, TRUE, '07:00:00', '22:00:00'),       -- Friday
    (6, TRUE, '08:00:00', '20:00:00');       -- Saturday

-- ============================================================
-- INDEXES FOR PERFORMANCE
-- ============================================================

-- Users
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_user_code ON users(user_code);
CREATE INDEX idx_users_is_active ON users(is_active);

-- Vendors
CREATE INDEX idx_vendors_email ON vendors(email);
CREATE INDEX idx_vendors_vendor_code ON vendors(vendor_code);
CREATE INDEX idx_vendors_approval_status ON vendors(approval_status);
CREATE INDEX idx_vendors_is_active ON vendors(is_active);

-- Menu Items
CREATE INDEX idx_menu_items_vendor_id ON menu_items(vendor_id);
CREATE INDEX idx_menu_items_category_id ON menu_items(category_id);
CREATE INDEX idx_menu_items_is_available ON menu_items(is_available);
CREATE INDEX idx_menu_items_is_deleted ON menu_items(is_deleted);

-- Orders
CREATE INDEX idx_orders_user_id ON orders(user_id);
CREATE INDEX idx_orders_vendor_id ON orders(vendor_id);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_order_code ON orders(order_code);
CREATE INDEX idx_orders_created_at ON orders(created_at);

-- Order Items
CREATE INDEX idx_order_items_order_id ON order_items(order_id);
CREATE INDEX idx_order_items_menu_item_id ON order_items(menu_item_id);

-- Carts
CREATE INDEX idx_carts_user_id ON carts(user_id);
CREATE INDEX idx_carts_vendor_id ON carts(vendor_id);

-- Cart Items
CREATE INDEX idx_cart_items_cart_id ON cart_items(cart_id);

-- Notifications
CREATE INDEX idx_notifications_recipient_id ON notifications(recipient_id);
CREATE INDEX idx_notifications_is_read ON notifications(is_read);
CREATE INDEX idx_notifications_created_at ON notifications(created_at);

-- Ratings
CREATE INDEX idx_ratings_vendor_id ON ratings_reviews(vendor_id);
CREATE INDEX idx_ratings_user_id ON ratings_reviews(user_id);
CREATE INDEX idx_ratings_menu_item_id ON ratings_reviews(menu_item_id);

-- Spending Records
CREATE INDEX idx_spending_user_id ON spending_records(user_id);
CREATE INDEX idx_spending_spent_at ON spending_records(spent_at);

-- Audit Logs
CREATE INDEX idx_audit_logs_admin_id ON audit_logs(admin_id);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at);

-- ============================================================
-- FUNCTIONS AND TRIGGERS
-- ============================================================

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply trigger to relevant tables
CREATE TRIGGER update_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_vendors_updated_at
    BEFORE UPDATE ON vendors
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_admins_updated_at
    BEFORE UPDATE ON admins
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_menu_items_updated_at
    BEFORE UPDATE ON menu_items
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_carts_updated_at
    BEFORE UPDATE ON carts
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_cart_items_updated_at
    BEFORE UPDATE ON cart_items
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_orders_updated_at
    BEFORE UPDATE ON orders
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_budget_updated_at
    BEFORE UPDATE ON budget
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_disputes_updated_at
    BEFORE UPDATE ON disputes
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_ratings_updated_at
    BEFORE UPDATE ON ratings_reviews
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================
-- SEQUENCE FUNCTIONS FOR READABLE CODES
-- ============================================================

-- Generate User Code: USR-000001
CREATE SEQUENCE IF NOT EXISTS user_code_seq START 1;
CREATE OR REPLACE FUNCTION generate_user_code()
RETURNS VARCHAR AS $$
BEGIN
    RETURN 'USR-' || LPAD(nextval('user_code_seq')::TEXT, 6, '0');
END;
$$ LANGUAGE plpgsql;

-- Generate Vendor Code: VND-000001
CREATE SEQUENCE IF NOT EXISTS vendor_code_seq START 1;
CREATE OR REPLACE FUNCTION generate_vendor_code()
RETURNS VARCHAR AS $$
BEGIN
    RETURN 'VND-' || LPAD(nextval('vendor_code_seq')::TEXT, 6, '0');
END;
$$ LANGUAGE plpgsql;

-- Generate Admin Code: ADM-000001
CREATE SEQUENCE IF NOT EXISTS admin_code_seq START 1;
CREATE OR REPLACE FUNCTION generate_admin_code()
RETURNS VARCHAR AS $$
BEGIN
    RETURN 'ADM-' || LPAD(nextval('admin_code_seq')::TEXT, 6, '0');
END;
$$ LANGUAGE plpgsql;

-- Generate Order Code: ORD-20240101-0001
CREATE SEQUENCE IF NOT EXISTS order_code_seq START 1;
CREATE OR REPLACE FUNCTION generate_order_code()
RETURNS VARCHAR AS $$
BEGIN
    RETURN 'ORD-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-'
        || LPAD(nextval('order_code_seq')::TEXT, 4, '0');
END;
$$ LANGUAGE plpgsql;

-- Generate Item Code: ITM-000001
CREATE SEQUENCE IF NOT EXISTS item_code_seq START 1;
CREATE OR REPLACE FUNCTION generate_item_code()
RETURNS VARCHAR AS $$
BEGIN
    RETURN 'ITM-' || LPAD(nextval('item_code_seq')::TEXT, 6, '0');
END;
$$ LANGUAGE plpgsql;

-- Generate Dispute Code: DSP-000001
CREATE SEQUENCE IF NOT EXISTS dispute_code_seq START 1;
CREATE OR REPLACE FUNCTION generate_dispute_code()
RETURNS VARCHAR AS $$
BEGIN
    RETURN 'DSP-' || LPAD(nextval('dispute_code_seq')::TEXT, 6, '0');
END;
$$ LANGUAGE plpgsql;

-- Generate Application Code: APP-000001
CREATE SEQUENCE IF NOT EXISTS application_code_seq START 1;
CREATE OR REPLACE FUNCTION generate_application_code()
RETURNS VARCHAR AS $$
BEGIN
    RETURN 'APP-' || LPAD(nextval('application_code_seq')::TEXT, 6, '0');
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- SEED ADMIN ACCOUNT
-- Password: Admin@1234 (bcrypt hashed - change immediately)
-- Run: node -e "require('bcrypt').hash('Admin@1234',12).then(console.log)"
-- Then replace the hash below with your generated hash
-- ============================================================
INSERT INTO admins (
    admin_code,
    username,
    email,
    password_hash,
    full_name,
    role,
    is_active
) VALUES (
    generate_admin_code(),
    'superadmin',
    'admin@unifood.edu.gh',
    '$2b$12$placeholderHashReplaceThisWithRealBcryptHash',
    'Super Administrator',
    'super_admin',
    TRUE
) ON CONFLICT (email) DO NOTHING;

-- ============================================================
-- END OF SCHEMA
-- ============================================================
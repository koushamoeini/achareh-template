CREATE SCHEMA marketplace;
SET LOCAL search_path TO marketplace, pg_catalog;

CREATE TABLE bookings (id TEXT PRIMARY KEY, service TEXT, city TEXT, name TEXT, phone TEXT, address TEXT, date TEXT, created_at TEXT);

CREATE TABLE order_details (booking_id TEXT PRIMARY KEY REFERENCES bookings(id), token_hash TEXT NOT NULL, slot TEXT NOT NULL, quantity bigint NOT NULL, coupon TEXT, subtotal bigint, discount bigint, total bigint, deposit bigint, status TEXT NOT NULL DEFAULT 'awaiting_payment');

CREATE TABLE payments (id TEXT PRIMARY KEY, booking_id TEXT REFERENCES bookings(id), authority TEXT UNIQUE, amount bigint NOT NULL, status TEXT NOT NULL, ref_id TEXT, created_at bigint NOT NULL);

CREATE TABLE browser_sessions (hash TEXT PRIMARY KEY, expires_at bigint NOT NULL);

CREATE TABLE browser_orders (session_hash TEXT REFERENCES browser_sessions(hash), booking_id TEXT REFERENCES bookings(id), PRIMARY KEY(session_hash,booking_id));

CREATE TABLE order_locations (booking_id TEXT PRIMARY KEY REFERENCES bookings(id),latitude double precision NOT NULL,longitude double precision NOT NULL,street TEXT NOT NULL,plaque TEXT NOT NULL,unit TEXT NOT NULL,postal_code TEXT NOT NULL);

CREATE TABLE national_match_budget (
    phone TEXT PRIMARY KEY, attempts bigint NOT NULL, expires bigint NOT NULL, last_attempt bigint NOT NULL
  );

CREATE TABLE users (id TEXT PRIMARY KEY,name TEXT NOT NULL,phone TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,created_at TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer','professional')));

CREATE TABLE saved_addresses (id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),title TEXT NOT NULL,city TEXT NOT NULL,latitude double precision NOT NULL,longitude double precision NOT NULL,street TEXT NOT NULL,plaque TEXT NOT NULL,unit TEXT NOT NULL,postal_code TEXT NOT NULL);

CREATE TABLE account_sessions (hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires_at bigint NOT NULL);

CREATE TABLE user_orders (booking_id TEXT PRIMARY KEY REFERENCES bookings(id),user_id TEXT NOT NULL REFERENCES users(id));

CREATE TABLE site_admins (user_id TEXT PRIMARY KEY REFERENCES users(id));

CREATE TABLE identity_reviewers (user_id TEXT PRIMARY KEY REFERENCES site_admins(user_id) ON DELETE CASCADE);

CREATE TABLE site_support (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE);

CREATE TABLE suspended_accounts (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE);

CREATE TABLE user_address_districts (address_id TEXT PRIMARY KEY REFERENCES saved_addresses(id) ON DELETE CASCADE,district TEXT NOT NULL);

CREATE TABLE user_location_preferences (user_id TEXT PRIMARY KEY REFERENCES users(id),address_id TEXT REFERENCES saved_addresses(id) ON DELETE SET NULL);

CREATE TABLE service_providers (id TEXT PRIMARY KEY,name TEXT NOT NULL,city TEXT NOT NULL,latitude double precision NOT NULL,longitude double precision NOT NULL,coverage_km double precision NOT NULL CHECK(coverage_km>0),active bigint NOT NULL DEFAULT 1);

CREATE TABLE provider_services (provider_id TEXT REFERENCES service_providers(id),service_id TEXT NOT NULL,PRIMARY KEY(provider_id,service_id));

CREATE TABLE specialist_details (
    user_id TEXT PRIMARY KEY REFERENCES users(id), first_name TEXT NOT NULL,
    last_name TEXT NOT NULL, bio TEXT NOT NULL, experience bigint NOT NULL,
    national_id bytea, review_state TEXT NOT NULL DEFAULT 'pending'
  , onboarding bigint NOT NULL DEFAULT 0, review_note TEXT, reviewed_by TEXT, reviewed_at TEXT, submission_key TEXT);

CREATE TABLE specialist_documents (
    user_id TEXT NOT NULL REFERENCES specialist_details(user_id), kind TEXT NOT NULL,
    mime TEXT NOT NULL, contents bytea NOT NULL, file_key TEXT, capture_code TEXT, PRIMARY KEY(user_id,kind)
  );

CREATE TABLE specialist_captures (
    user_id TEXT PRIMARY KEY REFERENCES specialist_details(user_id), token TEXT NOT NULL,
    code TEXT NOT NULL, expires bigint NOT NULL
  );

CREATE TABLE professional_profiles (
    user_id TEXT PRIMARY KEY REFERENCES users(id),
    city TEXT NOT NULL,
    specialties TEXT NOT NULL,
    accepting bigint NOT NULL CHECK(accepting IN (0,1))
  );

CREATE TABLE specialist_rates (
    user_id TEXT NOT NULL REFERENCES professional_profiles(user_id),
    service TEXT NOT NULL, price bigint NOT NULL, PRIMARY KEY(user_id,service)
  );

CREATE TABLE professional_work_areas (user_id TEXT NOT NULL REFERENCES users(id), city TEXT NOT NULL, district TEXT NOT NULL, PRIMARY KEY(user_id,city,district));

CREATE TABLE ad_campaigns (
    id TEXT PRIMARY KEY, sponsor TEXT NOT NULL, title TEXT NOT NULL,
    message TEXT NOT NULL, url TEXT NOT NULL, cta TEXT NOT NULL,
    placement TEXT NOT NULL CHECK (placement IN ('banner','popup')),
    enabled bigint NOT NULL CHECK (enabled IN (0,1)), starts_at bigint,
    ends_at bigint, updated_at bigint NOT NULL
  );

CREATE TABLE order_assignments (
    id TEXT PRIMARY KEY, booking_id TEXT NOT NULL REFERENCES bookings(id),
    professional_id TEXT NOT NULL REFERENCES professional_profiles(user_id),
    assigned_at TEXT NOT NULL, ended_at TEXT
  );

CREATE TABLE work_requests (
    id TEXT PRIMARY KEY, customer TEXT NOT NULL REFERENCES users(id), service TEXT NOT NULL,
    title TEXT NOT NULL, description TEXT NOT NULL, city TEXT NOT NULL, created TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open', selected TEXT
  );

CREATE TABLE work_request_images (
    id TEXT PRIMARY KEY, work TEXT NOT NULL REFERENCES work_requests(id),
    mime TEXT NOT NULL, contents bytea NOT NULL
  );

CREATE TABLE work_request_districts (work TEXT PRIMARY KEY REFERENCES work_requests(id),district TEXT NOT NULL);

CREATE TABLE work_conversations (
    id TEXT PRIMARY KEY, work TEXT NOT NULL REFERENCES work_requests(id),
    professional TEXT NOT NULL REFERENCES professional_profiles(user_id), created TEXT NOT NULL, accepted bigint NOT NULL DEFAULT 0,
    UNIQUE(work,professional)
  );

CREATE TABLE work_messages (
    id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, thread TEXT NOT NULL REFERENCES work_conversations(id),
    sender TEXT NOT NULL REFERENCES users(id), body TEXT NOT NULL, created TEXT NOT NULL
  );

CREATE TABLE work_phone_shares (
    thread TEXT NOT NULL REFERENCES work_conversations(id),
    sender TEXT NOT NULL REFERENCES users(id),
    message bigint NOT NULL UNIQUE REFERENCES work_messages(id),
    phone TEXT NOT NULL,
    PRIMARY KEY(thread,sender)
  );

CREATE TABLE work_request_addresses (
    work TEXT PRIMARY KEY REFERENCES work_requests(id), title TEXT NOT NULL, city TEXT NOT NULL,
    latitude double precision NOT NULL, longitude double precision NOT NULL, street TEXT NOT NULL,
    plaque TEXT NOT NULL, unit TEXT NOT NULL, postal_code TEXT NOT NULL
  );

CREATE TABLE work_reviews (
    work TEXT PRIMARY KEY REFERENCES work_requests(id), professional TEXT NOT NULL REFERENCES users(id),
    rating bigint NOT NULL CHECK(rating BETWEEN 1 AND 5), comment TEXT NOT NULL, created TEXT NOT NULL
  );

CREATE TABLE wallet_conversation_charges (
    conversation_id TEXT PRIMARY KEY REFERENCES work_conversations(id),
    user_id TEXT NOT NULL REFERENCES users(id), amount bigint NOT NULL CHECK(amount>0), created_at bigint NOT NULL
  );

CREATE TABLE booking_reviews (
    booking TEXT PRIMARY KEY REFERENCES bookings(id), professional TEXT NOT NULL REFERENCES users(id),
    rating bigint NOT NULL CHECK(rating BETWEEN 1 AND 5), comment TEXT NOT NULL, created TEXT NOT NULL
  );

CREATE TABLE customer_work_ratings (
      work TEXT PRIMARY KEY REFERENCES work_requests(id),
      customer TEXT NOT NULL REFERENCES users(id),
      rating bigint NOT NULL CHECK(rating BETWEEN 1 AND 5)
    );

CREATE TABLE specialist_showcase (
      user_id TEXT NOT NULL REFERENCES users(id), id TEXT NOT NULL,
      caption TEXT NOT NULL, image bytea NOT NULL, PRIMARY KEY(user_id,id)
    );

CREATE TABLE public_professional_profiles (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE
  );

CREATE TABLE support_tickets (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id),
      subject TEXT NOT NULL, closed bigint NOT NULL DEFAULT 0, updated bigint NOT NULL
    );

CREATE TABLE support_messages (
      id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, ticket TEXT NOT NULL REFERENCES support_tickets(id),
      author TEXT NOT NULL REFERENCES users(id), staff bigint NOT NULL, body TEXT NOT NULL,
      created bigint NOT NULL
    );

CREATE TABLE support_ticket_requests (
      ticket TEXT PRIMARY KEY REFERENCES support_tickets(id) ON DELETE CASCADE,
      work TEXT NOT NULL REFERENCES work_requests(id)
    );

CREATE TABLE site_notice (id bigint PRIMARY KEY CHECK(id=1), body TEXT NOT NULL);

CREATE TABLE wallet_payments (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
    amount bigint NOT NULL CHECK(amount BETWEEN 10000 AND 5000000),
    authority TEXT UNIQUE, status TEXT NOT NULL, ref_id TEXT, created_at bigint NOT NULL
  );

CREATE TABLE wallet_ledger (
    payment_id TEXT PRIMARY KEY REFERENCES wallet_payments(id),
    user_id TEXT NOT NULL REFERENCES users(id), amount bigint NOT NULL CHECK(amount>0),
    created_at bigint NOT NULL
  );

CREATE TABLE admin_user_audit (
    id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, actor TEXT NOT NULL REFERENCES users(id),
    target TEXT NOT NULL REFERENCES users(id), changes TEXT NOT NULL, created_at bigint NOT NULL
  );

CREATE UNIQUE INDEX one_open_payment ON payments(booking_id) WHERE status IN ('requesting','pending');

CREATE INDEX national_match_budget_expiry ON national_match_budget(expires);

CREATE INDEX user_orders_owner ON user_orders(user_id);

CREATE UNIQUE INDEX one_current_assignment ON order_assignments(booking_id) WHERE ended_at IS NULL;

CREATE INDEX assignments_by_professional ON order_assignments(professional_id,assigned_at);

CREATE INDEX workspace_request_images ON work_request_images(work);

CREATE INDEX workspace_messages ON work_messages(thread,id);

CREATE INDEX workspace_customers ON work_requests(customer,created);

CREATE INDEX workspace_specialists ON work_conversations(professional,created);

CREATE INDEX workspace_reviews ON work_reviews(professional,created);

CREATE INDEX booking_reviews_specialist ON booking_reviews(professional,created);

CREATE INDEX customer_work_ratings_owner ON customer_work_ratings(customer);

CREATE INDEX support_owner ON support_tickets(owner, updated DESC);

CREATE INDEX support_queue ON support_tickets(closed, updated DESC);

CREATE INDEX support_thread ON support_messages(ticket, id DESC);

CREATE UNIQUE INDEX one_open_wallet_payment ON wallet_payments(user_id)
    WHERE status IN ('requesting','pending');

CREATE UNIQUE INDEX wallet_receipt ON wallet_payments(ref_id) WHERE ref_id IS NOT NULL;

CREATE INDEX wallet_owner ON wallet_ledger(user_id,created_at);

CREATE INDEX admin_user_audit_target ON admin_user_audit(target,id DESC);

-- Explicit identity columns preserve the order formerly provided by SQLite rowid.
ALTER TABLE user_orders ADD COLUMN row_order bigint GENERATED BY DEFAULT AS IDENTITY;
ALTER TABLE browser_orders ADD COLUMN row_order bigint GENERATED BY DEFAULT AS IDENTITY;
ALTER TABLE saved_addresses ADD COLUMN row_order bigint GENERATED BY DEFAULT AS IDENTITY;
ALTER TABLE order_assignments ADD COLUMN row_order bigint GENERATED BY DEFAULT AS IDENTITY;
ALTER TABLE specialist_showcase ADD COLUMN row_order bigint GENERATED BY DEFAULT AS IDENTITY;
ALTER TABLE work_request_images ADD COLUMN row_order bigint GENERATED BY DEFAULT AS IDENTITY;

CREATE TABLE storage_import (id smallint PRIMARY KEY CHECK (id = 1), finished_at timestamptz NOT NULL DEFAULT now());
RESET search_path;

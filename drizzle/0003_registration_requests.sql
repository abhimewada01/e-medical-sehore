-- Student / library access requests submitted from the registration page.
CREATE TABLE IF NOT EXISTS registration_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_type varchar(16) NOT NULL,
  full_name varchar(255) NOT NULL,
  email varchar(255) NOT NULL,
  phone varchar(20),
  institution_name varchar(255) NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'PENDING',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_registration_requests_status ON registration_requests (status);
CREATE INDEX IF NOT EXISTS idx_registration_requests_email ON registration_requests (email);

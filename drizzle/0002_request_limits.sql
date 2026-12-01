CREATE TABLE request_limits (
  address_hash text PRIMARY KEY NOT NULL,
  window_start integer NOT NULL,
  hits integer NOT NULL CHECK (hits BETWEEN 1 AND 31)
);
--> statement-breakpoint
CREATE INDEX request_limits_expiry ON request_limits (window_start);

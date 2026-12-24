-- What Stripe says about each customer. Refreshed from Stripe, never edited by hand.
create table "billing" (
  "userId" text not null primary key references "user" ("id") on delete cascade,
  "customerId" text unique,
  "customerEmail" text,
  "subscriptionId" text,
  "plan" text,
  "status" text,
  "periodEnd" integer,          -- when the current month ends (Unix seconds)
  "endsAt" integer,             -- set when the plan is cancelled and will stop
  "nextPlan" text,              -- set when a smaller plan starts next month
  "asOf" integer not null default 0  -- when this was read from Stripe (milliseconds)
);
create index "billing_periodEnd_idx" on "billing" ("periodEnd");

-- The balance. Only the trigger below changes it, so it always equals the history.
create table "credits" (
  "userId" text not null primary key references "user" ("id") on delete cascade,
  "monthly" integer not null default 0 check ("monthly" >= 0),     -- from the plan, replaced every month
  "extra" integer not null default 0 check ("extra" >= 0),         -- bought or free, never expire
  "allowance" integer not null default 0                           -- what "monthly" started at this month
);

-- The history: one line for every credit added or used. "ref" is unique, so the
-- same payment or the same letter can never count twice.
create table "credit_entry" (
  "id" integer primary key,
  "userId" text not null references "user" ("id") on delete cascade,
  "ref" text not null unique,
  "kind" text not null,
  "monthly" integer not null default 0,
  "extra" integer not null default 0,
  "createdAt" integer not null
);
create index "credit_entry_userId_idx" on "credit_entry" ("userId", "id");

create trigger "credit_entry_applied" after insert on "credit_entry"
begin
  update "credits" set
    "monthly" = "monthly" + new."monthly",
    "extra" = "extra" + new."extra",
    "allowance" = case new."kind"
      when 'plan' then "monthly" + new."monthly"
      when 'upgrade' then "allowance" + new."monthly"
      when 'end' then 0
      else "allowance" end
  where "userId" = new."userId";
end;

-- Who already had the free credits, as a scrambled email, so deleting an account
-- and signing up again doesn't give them twice.
create table "welcomed" (
  "emailHash" text not null primary key,
  "userId" text not null
);

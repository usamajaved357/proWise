-- No more plans: people buy credits once and use them on anything. Replaces the
-- tables from 0002, which were never used by real customers.
drop trigger "credit_entry_applied";
drop table "credit_entry";
drop table "credits";
drop table "billing";

-- Who each person is in Stripe.
create table "billing" (
  "userId" text not null primary key references "user" ("id") on delete cascade,
  "customerId" text not null unique,
  "customerEmail" text not null
);

-- The balance. Only the trigger below changes it, so it always equals the history.
create table "credits" (
  "userId" text not null primary key references "user" ("id") on delete cascade,
  "balance" integer not null default 0 check ("balance" >= 0)
);

-- The history: one line for every credit added or used. "ref" is unique, so the
-- same payment or the same letter can never count twice.
create table "credit_entry" (
  "id" integer primary key,
  "userId" text not null references "user" ("id") on delete cascade,
  "ref" text not null unique,
  "kind" text not null,
  "amount" integer not null,
  "createdAt" integer not null
);
create index "credit_entry_userId_idx" on "credit_entry" ("userId", "id");

create trigger "credit_entry_applied" after insert on "credit_entry"
begin
  update "credits" set "balance" = "balance" + new."amount" where "userId" = new."userId";
end;

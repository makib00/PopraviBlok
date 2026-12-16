// Static schema-contract checks: these inspect SQL migrations, NOT live PostgreSQL behavior.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const sql = (filename) => readFileSync(resolve(here, '../supabase/migrations', filename), 'utf8');
const membership = sql('20261105134820_buildings_and_memberships.sql');
const issues = sql('20261107135238_issues.sql');
const events = sql('20261108152848_issue_events_and_transitions.sql');
const technician = sql('20261108155642_technician_exclusive_role.sql');

test('database defines building approval and member roles', () => {
  assert.match(membership, /create type approval_status as enum/i);
  assert.match(membership, /create type member_role as enum/i);
});
test('database defines issue status and priority enums', () => {
  assert.match(issues, /create type issue_priority as enum/i);
  assert.match(issues, /create type issue_status as enum/i);
});
test('issues have row level security enabled', () => {
  assert.match(issues, /alter table issues enable row level security/i);
});
test('issue events have row level security enabled', () => {
  assert.match(events, /alter table issue_events enable row level security/i);
});
test('status transitions are controlled in database code', () => {
  assert.match(events, /create function transition_issue\(/i);
  assert.match(events, /raise exception 'Prehod/i);
});
test('technician role conflicts are enforced by trigger', () => {
  assert.match(technician, /create function forbid_technician_conflicts/i);
  assert.match(technician, /create trigger memberships_no_technician_conflict/i);
});

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FEEDBACK_AREAS, FEEDBACK_TYPES, MAX_TEXT, MAX_TITLE } from './feedback';

// The send_feedback database function as last defined.
function sendFeedbackSql() {
  const folder = join(import.meta.dirname, '../../supabase/migrations');
  const migrations = readdirSync(folder).sort().map((file) => readFileSync(join(folder, file), 'utf8'));
  return migrations.findLast((sql) => /create (or replace )?function send_feedback\(/.test(sql))!;
}

describe('Feedback form and database', () => {
  const sql = sendFeedbackSql();

  it('accept the same types', () => {
    const list = sql.match(/feedback->>'type' in \(([^)]*)\)/)![1];
    expect([...list.matchAll(/'([^']*)'/g)].map(([, type]) => type)).toEqual([...FEEDBACK_TYPES]);
  });

  it('accept the same areas', () => {
    expect(JSON.parse(sql.match(/feedback->'areas' <@ '(\[.*\])'/)![1])).toEqual([...FEEDBACK_AREAS]);
  });

  it('allow the same lengths', () => {
    const limits = [...sql.matchAll(/char_length\(feedback->>'(\w+)'\) <= (\d+)/g)].map(([, field, max]) => [field, Number(max)]);
    expect(Object.fromEntries(limits)).toEqual({ title: MAX_TITLE, wanted: MAX_TEXT, context: MAX_TEXT });
  });
});

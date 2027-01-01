// What an Admin sends from the Feedback page. The database function send_feedback checks the same values.
export const FEEDBACK_AREAS = [
  'Recipes', 'Hero Photos', 'Search & browsing', 'Categories & Tags', 'Log in', 'Look and feel', 'Other',
] as const;

export type FeedbackArea = (typeof FEEDBACK_AREAS)[number];

// Also the GitHub labels.
export const FEEDBACK_TYPES = ['bug', 'feature request'] as const;

export type FeedbackType = (typeof FEEDBACK_TYPES)[number];

export interface Feedback {
  type: FeedbackType;
  areas: FeedbackArea[];
  title: string;
  wanted: string;
  // When it would be used, or what happened.
  context: string;
}

export const MAX_TITLE = 256;
export const MAX_TEXT = 10000;

// Issues with the feedback label, open and closed.
export const ALL_FEEDBACK_URL =
  'https://github.com/f-jooste/de-re-coquinaria/issues?q=is%3Aissue%20label%3Afeedback';

export type FeedbackFields = Omit<Feedback, 'type'> & { type: FeedbackType | null };

export const emptyFeedback: FeedbackFields = { type: null, areas: [], title: '', wanted: '', context: '' };

type ParsedFeedback = { ok: true; feedback: Feedback } | { ok: false; problems: string[] };

export function parseFeedback(fields: FeedbackFields): ParsedFeedback {
  const { type, areas } = fields;
  const title = fields.title.trim();
  const wanted = fields.wanted.trim();
  const context = fields.context.trim();

  const problems: string[] = [];
  if (!type) problems.push('Choose Bug or Feature request.');
  if (areas.length === 0) problems.push('Pick at least one area.');
  if (!title) problems.push('Add a title.');
  if (title.length > MAX_TITLE) problems.push(`Shorten the title to ${MAX_TITLE} characters.`);
  if (!wanted) problems.push('Say what you want.');
  if (wanted.length > MAX_TEXT) problems.push(`Shorten what you want to ${MAX_TEXT} characters.`);
  if (!context) problems.push('Say when you would use it, or what happened.');
  if (context.length > MAX_TEXT) problems.push(`Shorten when you would use it, or what happened, to ${MAX_TEXT} characters.`);

  return type && problems.length === 0
    ? { ok: true, feedback: { type, areas, title, wanted, context } }
    : { ok: false, problems };
}

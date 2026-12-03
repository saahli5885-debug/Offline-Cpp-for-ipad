export type BetterCommentKind =
  | 'alert'
  | 'question'
  | 'highlight'
  | 'todo'
  | 'heading'
  | 'strikethrough';

export interface BetterCommentTagInfo {
  kind: BetterCommentKind;
  prefix: string;
  label: string;
  example: string;
  darkColor: string;
  lightColor: string;
}

export const BETTER_COMMENT_TAGS: BetterCommentTagInfo[] = [
  {
    kind: 'alert',
    prefix: '// !',
    label: 'Важно / ошибка',
    example: '// ! Не забыть free(ptr)',
    darkColor: '#FB7185',
    lightColor: '#DC2626',
  },
  {
    kind: 'question',
    prefix: '// ?',
    label: 'Вопрос',
    example: '// ? Почему O(N log N)',
    darkColor: '#38BDF8',
    lightColor: '#0284C7',
  },
  {
    kind: 'highlight',
    prefix: '// *',
    label: 'Ключевое / формула',
    example: '// * *(a + i) == a[i]',
    darkColor: '#34D399',
    lightColor: '#059669',
  },
  {
    kind: 'todo',
    prefix: '// TODO:',
    label: 'Задача / ДЗ',
    example: '// TODO: дописать ввод',
    darkColor: '#FBBF24',
    lightColor: '#D97706',
  },
  {
    kind: 'heading',
    prefix: '// #',
    label: 'Раздел конспекта',
    example: '// # Указатели и массивы',
    darkColor: '#C084FC',
    lightColor: '#7C3AED',
  },
  {
    kind: 'strikethrough',
    prefix: '// //',
    label: 'Старый код',
    example: '// // old_fn();',
    darkColor: '#7B8494',
    lightColor: '#64748B',
  },
];

/**
 * Classifies a C/C++ single-line comment (`// ...`) into a Better Comments tag kind.
 * Returns null for ordinary comments so they keep the theme/user comment color.
 */
export function classifyBetterComment(commentText: string): BetterCommentKind | null {
  if (!commentText.startsWith('//')) return null;
  const body = commentText.slice(2).trimStart();
  if (!body) return null;

  if (body.startsWith('//')) return 'strikethrough';
  if (/^!+(?:\s|$|[:\-—])/u.test(body)) return 'alert';
  if (/^\?+(?:\s|$|[:\-—])/u.test(body)) return 'question';
  if (/^\*+(?:\s|$|[:\-—])/u.test(body)) return 'highlight';
  if (/^(?:TODO|FIXME|ДЗ|ЗАДАЧА)(?:\b|[:!\s\-—]|$)/iu.test(body)) return 'todo';
  if (/^(?:#{1,3}\s|===|---)/u.test(body)) return 'heading';

  return null;
}

export function getBetterCommentClassName(
  kind: BetterCommentKind,
  mode: 'dark' | 'light'
): string {
  return `cm-bc-${kind}-${mode}`;
}

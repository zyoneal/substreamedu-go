import fs from 'fs';
import path from 'path';

const read = (file: string) => fs.readFileSync(path.resolve(__dirname, file), 'utf8');

describe('Plerdy tracking code', () => {
  const html = read('../public/index.html');

  it('is in the page head once, outside React', () => {
    const head = html.slice(0, html.indexOf('</head>'));
    expect(head.match(/data-plerdy_code/g)).toHaveLength(1);
    expect(html.match(/data-plerdy_code/g)).toHaveLength(1);
  });

  it('comes from a host that the production script-src allows', () => {
    const host = html.match(/s\.src = "(https:\/\/[^/]+)/)?.[1];
    expect(host).toBe('https://a.plerdy.com');
    const scripts = read('../../Caddyfile').match(/script-src ([^;]+);/)?.[1].split(' ');
    expect(scripts).toContain(host);
  });

  // Plerdy masks form values but records page text; it skips whatever is marked data-private.
  it.each([
    'AdminDashboard/UserRow.tsx', 'AdminDashboard/UserList.tsx', 'GroupsPage/GroupDetailPage.tsx',
    'GroupsPage/classroom/MemberTable.tsx', 'GroupsPage/classroom/Homework.tsx', 'GroupsPage/classroom/ClassScene.tsx',
    'LessonPage/SubmissionReview.tsx', 'ProfilePage/ProfilePage.tsx', 'ProfilePage/AccountScene.tsx', 'ProfilePage/EditProfile.tsx',
  ])('keeps the names and emails in %s out of recordings', file => {
    expect(read(`components/${file}`)).toContain('data-private');
  });
});

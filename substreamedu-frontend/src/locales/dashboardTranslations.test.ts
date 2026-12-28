import { DASHBOARD_TRANSLATIONS } from './dashboardTranslations';
import { getLocaleMessages, HomeLocale } from './homeTranslations';

const USED = ['plan.title', 'plan.review', 'plan.empty', 'plan.first', 'plan.unavailable', 'plan.recall', 'plan.show', 'plan.resume',
  'dashboard.stats.streak', 'dashboard.stats.learning', 'dashboard.stats.sevenDayLoad', 'dashboard.learnFromContent',
  'dashboard.classes', 'dashboard.groups', 'dashboard.groups.desc', 'dashboard.telegramBot', 'dashboard.telegramBot.desc',
  'today.start', 'today.next', 'today.back', 'today.cityScale', 'today.save', 'today.howToSave',
  'today.breakdown', 'today.activity', 'today.total', 'today.loading'];

describe('dashboard languages', () => {
  it.each(Object.keys(DASHBOARD_TRANSLATIONS).filter(locale => locale !== 'en') as HomeLocale[])('%s has its own texts', locale => {
    const own = getLocaleMessages(locale);
    const english = getLocaleMessages('en');
    expect(USED.filter(id => !own[id] || own[id] === english[id])).toEqual([]);
  });
});

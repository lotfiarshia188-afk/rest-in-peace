export interface AchievementDef {
  id: string;
  titleFa: string;
  descFa: string;
  icon: 'trophy' | 'bolt' | 'radio';
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_broadcast',
    titleFa: 'اولین آنتن',
    descFa: 'اولین مرحله را با موفقیت تمام کردی.',
    icon: 'radio',
  },
  {
    id: 'combo_10',
    titleFa: 'دست سنگین',
    descFa: 'به کمبوی ۱۰ ضربه پشت سر هم رسیدی.',
    icon: 'bolt',
  },
  {
    id: 'combo_20',
    titleFa: 'ماشین کمبو',
    descFa: 'به کمبوی ۲۰ ضربه بی‌وقفه رسیدی.',
    icon: 'bolt',
  },
  {
    id: 'onair_master',
    titleFa: 'رو ایر حرفه‌ای',
    descFa: 'حالت ON AIR را ۵ بار فعال کردی.',
    icon: 'radio',
  },
  {
    id: 'laser_spammer',
    titleFa: 'لیزرباز',
    descFa: '۱۰ بار پرتو لیزر ویژه شلیک کردی.',
    icon: 'bolt',
  },
  {
    id: 'clean_stage',
    titleFa: 'بدون خراش',
    descFa: 'یک مرحله را بدون هیچ آسیبی تمام کردی.',
    icon: 'trophy',
  },
  {
    id: 'shard_hunter',
    titleFa: 'شکارچی سیگنال',
    descFa: 'تمام شاردها و میکروفون‌های یک مرحله را گرفتی.',
    icon: 'radio',
  },
  {
    id: 'mammad_found',
    titleFa: 'یه یادگاری',
    descFa: 'صحنه مخفی آرامستان را پیدا کردی.',
    icon: 'trophy',
  },
  {
    id: 'midboss_down',
    titleFa: 'فاتح بازارچه',
    descFa: 'غول بازار نئون را در مرحله ۶ شکست دادی.',
    icon: 'trophy',
  },
  {
    id: 'signal_restored',
    titleFa: 'پادشاه آنتن',
    descFa: 'نگهبان سیگنال را شکست دادی و بازی را تمام کردی.',
    icon: 'trophy',
  },
  {
    id: 'boss_rush_clear',
    titleFa: 'افسانه باس‌راش',
    descFa: 'هر ۳ موج چالش باس‌راش را پشت سر گذاشتی.',
    icon: 'trophy',
  },
  {
    id: 'boss_rush_fast',
    titleFa: 'اسپیدرانر',
    descFa: 'چالش باس‌راش را در کمتر از ۹۰ ثانیه تمام کردی.',
    icon: 'bolt',
  },
];

export function getAchievementById(id: string): AchievementDef | undefined {
  return ACHIEVEMENTS.find((a) => a.id === id);
}

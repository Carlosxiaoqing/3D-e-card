// 模板清单：新增模板时在对应节日文件里导出，再在这里登记
import christmas from './christmas.js';
import starwindow from './starwindow.js';
import spring from './spring.js';
import newyear from './newyear.js';
import birthday from './birthday.js';

export const FESTIVALS = [
  { id: 'christmas', name: '圣诞节' },
  { id: 'spring', name: '春节' },
  { id: 'newyear', name: '元旦' },
  { id: 'birthday', name: '生日' },
];

export const TEMPLATES = [...christmas, ...starwindow, ...spring, ...newyear, ...birthday];

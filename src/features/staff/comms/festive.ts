// Ready-made festive wishes for the owner's Messages page. Plain text only: no AI writing and no generated images
// (scope decision). Placeholders are filled per member like any template: {name} {gym}.
// They live in code, not in message_templates, so they are always there and the owner's own list stays theirs;
// picking one copies the text into the message box, where it can be edited before sending.

export const FESTIVE_TEMPLATES = [
  { id: 'festive-new-year', name: 'New Year', body: 'Happy New Year, {name}! Wishing you a strong, healthy year ahead. See you at the gym. – {gym}' },
  { id: 'festive-makar-sankranti', name: 'Makar Sankranti / Pongal / Lohri', body: 'Happy Makar Sankranti, Pongal and Lohri, {name}! Wishing you a harvest of good health and happiness. – {gym}' },
  { id: 'festive-republic-day', name: 'Republic Day', body: 'Happy Republic Day, {name}! Strong citizens, strong nation. – {gym}' },
  { id: 'festive-holi', name: 'Holi', body: 'Happy Holi, {name}! May your year be as bright as the colours today. Enjoy, and see you back at the gym. – {gym}' },
  { id: 'festive-eid', name: 'Eid', body: 'Eid Mubarak, {name}! Wishing you and your family peace, joy and good health. – {gym}' },
  { id: 'festive-independence-day', name: 'Independence Day', body: 'Happy Independence Day, {name}! Here is to freedom, fitness and a healthy India. – {gym}' },
  { id: 'festive-raksha-bandhan', name: 'Raksha Bandhan', body: 'Happy Raksha Bandhan, {name}! Wishing you and your loved ones a happy, healthy day. – {gym}' },
  { id: 'festive-ganesh-chaturthi', name: 'Ganesh Chaturthi', body: 'Happy Ganesh Chaturthi, {name}! May Bappa remove every obstacle on your way. – {gym}' },
  { id: 'festive-onam', name: 'Onam', body: 'Happy Onam, {name}! Wishing you a season of joy, good food and good health. – {gym}' },
  { id: 'festive-navratri', name: 'Navratri / Durga Puja / Dussehra', body: 'Happy Navratri, Durga Puja and Dussehra, {name}! Wishing you strength and good health this festive season. – {gym}' },
  { id: 'festive-diwali', name: 'Diwali', body: 'Happy Diwali, {name}! Wishing you light, health and happiness. Enjoy the sweets, we will see you after the festival. – {gym}' },
  { id: 'festive-gurpurab', name: 'Guru Nanak Jayanti', body: 'Happy Gurpurab, {name}! Wishing you peace, health and happiness. – {gym}' },
  { id: 'festive-christmas', name: 'Christmas', body: 'Merry Christmas, {name}! Wishing you a joyful, healthy holiday season. – {gym}' },
  { id: 'festive-general', name: 'Any festival', body: 'Warm festive wishes to you and your family, {name}! Stay happy and healthy. – {gym}' },
] as const

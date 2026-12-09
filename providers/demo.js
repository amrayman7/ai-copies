// Used when neither the copy nor the office has a Gemini key. Always clearly labelled.
module.exports = {
  label: 'demo',
  reply({ copy, task, lastUser }) {
    return `[رد تجريبي، لم يتم الاتصال بأي نموذج] أنا «${copy.name}» (${copy.role}). استلمت رسالتك: «${lastUser.slice(0, 120)}». ` +
      (task ? `مهمتي الحالية: ${task.replace(/[.。]$/, '').slice(0, 160)}. ` : '') +
      'لأعطيك ردودًا حقيقية، أضف مفتاح Gemini: من صفحة الإعدادات للمكتب، أو من تبويب «المفتاح» لهذه النسخة.';
  },
};

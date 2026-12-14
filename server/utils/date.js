function pad2(n) {
  return String(n).padStart(2, '0');
}

function getLocalDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  return `${y}-${m}-${d}`;
}

function getLocalCompactDateStr(date = new Date()) {
  return getLocalDateStr(date).replace(/-/g, '');
}

module.exports = {
  getLocalDateStr,
  getLocalCompactDateStr
};

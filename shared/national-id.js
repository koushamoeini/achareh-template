export function nationalIdValid(id) {
  if (!/^\d{10}$/.test(id) || /^(\d)\1{9}$/.test(id)) return false;
  const mod =
    [...id.slice(0, 9)].reduce((sum, n, i) => sum + Number(n) * (10 - i), 0) %
    11;
  return Number(id[9]) === (mod < 2 ? mod : 11 - mod);
}

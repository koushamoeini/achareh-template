// Municipal service areas. The customer selects the district; a map point alone
// is not precise enough to infer a municipal boundary.
const numbered = (count) =>
  Array.from({ length: count }, (_, i) => `منطقه ${i + 1}`);
export const cityDistricts = {
  تهران: numbered(22),
  کرج: numbered(10),
  اصفهان: numbered(15),
  شیراز: numbered(11),
  مشهد: [...numbered(12), "منطقه ثامن"],
};
export const validDistrict = (city, district) =>
  typeof district === "string" &&
  Boolean(cityDistricts[city]?.includes(district));

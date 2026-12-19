export const serviceCity = "تهران";

export const cityCenters = {
  تهران: [35.6892, 51.389],
  کرج: [35.84, 50.9391],
  اصفهان: [32.6546, 51.668],
  شیراز: [29.5918, 52.5837],
  مشهد: [36.2972, 59.6067],
};
export const latinDigits = (value) =>
  String(value ?? "").replace(/[۰-۹٠-٩]/g, (c) =>
    "۰۱۲۳۴۵۶۷۸۹".includes(c)
      ? "۰۱۲۳۴۵۶۷۸۹".indexOf(c)
      : "٠١٢٣٤٥٦٧٨٩".indexOf(c),
  );
export function validPoint(city, latitude, longitude) {
  const center = cityCenters[city];
  return (
    !!center &&
    typeof latitude === "number" &&
    typeof longitude === "number" &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude - center[0]) < 0.7 &&
    Math.abs(longitude - center[1]) < 0.9
  );
}
export function parseLocation(input = {}) {
  const { city, latitude, longitude } = input;
  if (!validPoint(city, latitude, longitude))
    throw Error(
      "موقعیت نشانی را روی نقشه و در محدوده شهر انتخاب‌شده تأیید کنید.",
    );
  const street = typeof input.street === "string" ? input.street.trim() : "";
  const plaque = latinDigits(input.plaque).trim(),
    unit = latinDigits(input.unit).trim(),
    postalCode = latinDigits(input.postalCode).trim();
  if (street.length < 10 || street.length > 350)
    throw Error("نشانی خیابان و کوچه را کامل وارد کنید.");
  if (!/^[\p{L}\p{N}\s/-]{1,20}$/u.test(plaque))
    throw Error(
      "پلاک را وارد کنید؛ برای ساختمان بدون پلاک، «بدون پلاک» بنویسید.",
    );
  if (unit && !/^[\p{L}\p{N}\s/-]{1,12}$/u.test(unit))
    throw Error("شماره واحد معتبر نیست.");
  if (postalCode && !/^\d{10}$/.test(postalCode))
    throw Error("کد پستی باید ۱۰ رقم باشد.");
  return { city, latitude, longitude, street, plaque, unit, postalCode };
}

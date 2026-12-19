import { services } from "./catalog.js";
import { serviceCity } from "../../shared/location.js";

export const cities = [serviceCity];
export const timeSlots = ["09:00-12:00", "12:00-15:00", "15:00-18:00"];
export function quote({ service, quantity = 1, coupon = "" } = {}) {
  const item = services.find((s) => s.id === service);
  if (
    !item ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 5 ||
    typeof coupon !== "string"
  )
    throw new Error("خدمت یا تعداد انتخاب‌شده معتبر نیست.");
  if (!Number.isFinite(item.price) || item.price <= 0)
    throw new Error(
      "تعرفه این تخصص هنوز تعیین نشده است؛ ثبت سفارش و پرداخت فعلاً فعال نیست.",
    );
  const code = coupon.trim().toUpperCase();
  if (code && code !== "KHANE10") throw new Error("کد تخفیف معتبر نیست.");
  const subtotal = item.price * quantity;
  const discount = code ? Math.min(100000, Math.floor(subtotal * 0.1)) : 0;
  const total = subtotal - discount;
  return {
    subtotal,
    discount,
    total,
    deposit: Math.min(50000, total),
    remaining: total - Math.min(50000, total),
    quantity,
    coupon: code,
  };
}

import React from "react";
import {
  Moon,
  Sun,
  LocateFixed,
  House,
  ArrowUpLeft,
  MapPin,
  ClipboardList,
  Search,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  ShieldCheck,
  Wallet,
  Headphones,
  CalendarCheck,
  LayoutGrid,
  Sparkles,
  Wrench,
  Hammer,
  Truck,
  Heart,
  Sprout,
  Wind,
  Armchair,
  Droplets,
  Zap,
  Star,
  UsersRound,
  Plus,
  X,
  Menu,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  SlidersHorizontal,
  CreditCard,
  Bookmark,
  Trash2,
  CheckCircle2,
  AlertCircle,
  LoaderCircle,
  Phone,
  ReceiptText,
  TicketPercent,
  Info,
  LogOut,
  Copy,
  ArrowUp,
  Minus,
  PackageCheck,
  CheckCheck,
  PawPrint,
  PartyPopper,
  CarFront,
  GraduationCap,
  PaintRoller,
  KeyRound,
  Laptop,
  Smartphone,
  Camera,
  Utensils,
  IdCard,
  FileText,
  MessageCircle,
  BriefcaseBusiness,
  Settings2,
  Upload,
} from "lucide-react";
const icons = {
  Moon,
  Sun,
  LocateFixed,
  House,
  ArrowUpLeft,
  MapPin,
  ClipboardList,
  Search,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  ShieldCheck,
  Wallet,
  Headphones,
  CalendarCheck,
  LayoutGrid,
  Sparkles,
  Wrench,
  Hammer,
  Truck,
  Heart,
  Sprout,
  Wind,
  Armchair,
  Droplets,
  Zap,
  Star,
  UsersRound,
  Plus,
  X,
  Menu,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  SlidersHorizontal,
  CreditCard,
  Bookmark,
  Trash2,
  CheckCircle2,
  AlertCircle,
  LoaderCircle,
  Phone,
  ReceiptText,
  TicketPercent,
  Info,
  LogOut,
  Copy,
  ArrowUp,
  Minus,
  PackageCheck,
  CheckCheck,
  PawPrint,
  PartyPopper,
  CarFront,
  GraduationCap,
  PaintRoller,
  KeyRound,
  Laptop,
  Smartphone,
  Camera,
  Utensils,
  IdCard,
  FileText,
  MessageCircle,
  BriefcaseBusiness,
  Settings2,
  Upload,
};
export function Icon({ name, size = 20, ...props }) {
  const Component = icons[name] || Wrench;
  return (
    <Component size={size} strokeWidth={1.7} aria-hidden="true" {...props} />
  );
}
export function Brand() {
  return (
    <a className="brand" href="/" aria-label="خانه‌یار، صفحه اصلی">
      <svg
        className="brand-mark"
        viewBox="0 0 80 80"
        width="40"
        height="40"
        aria-hidden="true"
      >
        <rect width="80" height="80" rx="20" fill="var(--brand)" />
        <path
          d="M18 47 40 24 62 47"
          fill="none"
          stroke="white"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="40" cy="58" r="6" fill="var(--gold)" />
      </svg>
      <span>خانه‌یار</span>
    </a>
  );
}
export function Empty({ icon = "Search", title, children }) {
  return (
    <div className="empty-state">
      <Icon name={icon} size={38} />
      <h2>{title}</h2>
      {children}
    </div>
  );
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <Icon name="LoaderCircle" className="spin" /> در حال دریافت اطلاعات…
    </div>
  );
}
export function Breadcrumb({ items }) {
  return (
    <nav className="breadcrumb" aria-label="مسیر صفحه">
      <a href="/">خانه</a>
      {items.map(([label, link], i) => (
        <React.Fragment key={i}>
          <Icon name="ChevronLeft" size={13} />
          {link ? (
            <a href={link}>{label}</a>
          ) : (
            <span aria-current="page">{label}</span>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
}

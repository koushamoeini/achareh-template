import { DatabaseSync, backup } from "node:sqlite";
import { randomBytes, scryptSync } from "node:crypto";
import { PostgresDatabase } from "../server/storage/postgres.js";

// Explicitly invoked sample data only; no existing records are modified.
const [databasePath, mode] = process.argv.slice(2);
const activitiesOnly = mode === "--activities-only";
const password = process.env.KHANEYAR_DEMO_PASSWORD;
if (
  !databasePath ||
  (mode && !activitiesOnly) ||
  (!activitiesOnly && (!password || password.length < 12))
) {
  throw new Error(
    "Provide a database path and KHANEYAR_DEMO_PASSWORD (12+ characters), or pass --activities-only for existing demo accounts.",
  );
}
const postgres = process.env.MARKETPLACE_STORAGE === "postgres";
if (postgres && process.env.KHANEYAR_DEMO_BACKUP)
  throw new Error("Take a PostgreSQL backup with pg_dump before seeding.");
const db = postgres ? new PostgresDatabase({ exclusive: false }) : new DatabaseSync(databasePath);
db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000");
if (process.env.KHANEYAR_DEMO_BACKUP)
  await backup(db, process.env.KHANEYAR_DEMO_BACKUP);
const now = new Date().toISOString();
const people = [
  ["customer-1", "مشتری آزمایشی یک", "09000004101", "customer"],
  ["customer-2", "مشتری آزمایشی دو", "09000004102", "customer"],
  ["customer-3", "مشتری آزمایشی سه", "09000004103", "customer"],
  ["pro-1", "متخصص آزمایشی لوله‌کشی", "09000004201", "professional"],
  ["pro-2", "متخصص آزمایشی نظافت", "09000004202", "professional"],
  ["pro-3", "متخصص آزمایشی نقاشی", "09000004203", "professional"],
];
const jobs = [
  [
    "customer-1",
    "pro-1",
    "plumbing",
    "نمونه: رفع نشتی زیر سینک",
    "نمونه: متخصص محل نشتی را بررسی و اتصال را تعمیر کرد.",
    5,
    "نظر آزمایشی: کار با دقت انجام شد.",
  ],
  [
    "customer-2",
    "pro-1",
    "plumbing",
    "نمونه: بررسی شیر آب",
    "نمونه: بررسی و تعمیر شیر آشپزخانه انجام شد.",
    4,
    "نظر آزمایشی: پاسخگویی و هماهنگی خوب بود.",
  ],
  [
    "customer-3",
    "pro-2",
    "home-clean",
    "نمونه: نظافت منزل",
    "نمونه: نظافت بخش‌های اصلی منزل انجام شد.",
    5,
    "نظر آزمایشی: نتیجه تمیز و رضایت‌بخش بود.",
  ],
  [
    "customer-1",
    "pro-2",
    "home-clean",
    "نمونه: نظافت آشپزخانه",
    "نمونه: نظافت آشپزخانه و سطوح انجام شد.",
    4,
    "نظر آزمایشی: کار با حوصله انجام شد.",
  ],
  [
    "customer-2",
    "pro-3",
    "decor-61a95b9e73",
    "نمونه: نقاشی اتاق",
    "نمونه: آماده‌سازی دیوار و رنگ‌آمیزی اتاق انجام شد.",
    5,
    "نظر آزمایشی: رنگ‌آمیزی مرتب بود.",
  ],
  [
    "customer-3",
    "pro-3",
    "decor-61a95b9e73",
    "نمونه: رنگ‌آمیزی دیوار",
    "نمونه: ترمیم سطح و رنگ‌آمیزی دیوار انجام شد.",
    4,
    "نظر آزمایشی: ارتباط و هماهنگی خوب بود.",
  ],
];
const requests = [
  {
    key: "sink",
    customer: "customer-1",
    professional: "pro-1",
    service: "plumbing",
    title: "نمونه: بررسی نشتی زیر سینک",
    description: "بعد از باز کردن شیر، از اتصال زیر سینک آب چکه می‌کند.",
    district: "منطقه ۳",
    status: "open",
    messages: [
      "سلام، می‌توانید فردا برای بررسی نشتی بیایید؟",
      "سلام، بله. لطفاً بگویید نشتی فقط هنگام استفاده از سینک اتفاق می‌افتد؟",
      "بله، وقتی شیر باز است زیر سینک خیس می‌شود.",
    ],
    ticket: {
      subject: "نمونه: سؤال درباره تغییر زمان بازدید",
      body: "برای تغییر زمان بازدید، باید درخواست جدید ثبت کنم؟",
    },
  },
  {
    key: "cleaning",
    customer: "customer-2",
    professional: "pro-2",
    service: "home-clean",
    title: "نمونه: نظافت قبل از اسباب‌کشی",
    description: "آشپزخانه، حمام و کف یک واحد خالی نیاز به نظافت دارند.",
    district: "منطقه ۵",
    status: "hired",
    messages: [
      "سلام، واحد خالی است. ترجیح می‌دهم صبح کار شروع شود.",
      "سلام، ساعت ۹ صبح مناسب است. مواد شوینده را همراه می‌آورم.",
      "ممنون، ساعت ۹ مناسب است.",
    ],
    ticket: {
      subject: "نمونه: هماهنگی ورود به ساختمان",
      body: "آیا می‌توانم توضیح ورود به ساختمان را بعد از انتخاب متخصص اضافه کنم؟",
      closed: true,
    },
  },
  {
    key: "paint",
    customer: "customer-3",
    service: "decor-61a95b9e73",
    title: "نمونه: رنگ‌آمیزی اتاق خواب",
    description: "یک اتاق ۱۲ متری با دیوارهای گچی نیاز به زیرسازی و رنگ دارد.",
    district: "منطقه ۷",
    status: "open",
    ticket: {
      subject: "نمونه: ضمیمه کردن عکس دیوار",
      body: "می‌خواهم عکس ترک دیوار را به همین درخواست اضافه کنم. از کدام بخش اقدام کنم؟",
    },
  },
];
const id = (suffix) => `demo-v1-${suffix}`;
const hash = () => {
  const salt = randomBytes(16).toString("hex");
  const key = scryptSync(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
  return `scrypt$32768$${salt}$${key.toString("hex")}`;
};
db.exec("BEGIN IMMEDIATE");
try {
  const work = db.prepare(
    "INSERT INTO work_requests (id,customer,service,title,description,city,created,status,selected) VALUES (?,?,?,?,?,?,?,?,?)",
  );
  const conversation = db.prepare(
    "INSERT INTO work_conversations (id,work,professional,created,accepted) VALUES (?,?,?,?,?)",
  );
  const message = db.prepare(
    "INSERT INTO work_messages (thread,sender,body,created) VALUES (?,?,?,?)",
  );
  if (!activitiesOnly) {
    if (
      db.prepare("SELECT 1 FROM users WHERE id LIKE 'demo-v1-%' LIMIT 1").get()
    )
      throw new Error("Sample data already exists; refusing to alter it.");
    const insertUser = db.prepare(
      "INSERT INTO users (id,name,phone,password_hash,created_at,role) VALUES (?,?,?,?,?,?)",
    );
    for (const [key, name, phone, role] of people)
      insertUser.run(id(key), name, phone, hash(), now, role);
    const profile = db.prepare(
      "INSERT INTO professional_profiles (user_id,city,specialties,accepting) VALUES (?,?,?,0)",
    );
    const details = db.prepare(
      "INSERT INTO specialist_details (user_id,first_name,last_name,bio,experience,review_state) VALUES (?,?,?,?,?,?)",
    );
    for (const [key, service, years, name] of [
      ["pro-1", "plumbing", 6, "آزمایشی لوله‌کشی"],
      ["pro-2", "home-clean", 4, "آزمایشی نظافت"],
      ["pro-3", "decor-61a95b9e73", 8, "آزمایشی نقاشی"],
    ]) {
      profile.run(id(key), "تهران", JSON.stringify([service]));
      details.run(
        id(key),
        "متخصص",
        name,
        "این پروفایل و سوابق آن صرفاً برای نمایش آزمایشی هستند.",
        years,
        "pending",
      );
    }
    const review = db.prepare(
      "INSERT INTO work_reviews (work,professional,rating,comment,created) VALUES (?,?,?,?,?)",
    );
    jobs.forEach(
      (
        [customer, pro, service, title, description, rating, comment],
        index,
      ) => {
        const workId = id(`work-${index}`),
          threadId = id(`thread-${index}`);
        work.run(
          workId,
          id(customer),
          service,
          title,
          description,
          "تهران",
          now,
          "completed",
          threadId,
        );
        conversation.run(threadId, workId, id(pro), now, 1);
        message.run(
          threadId,
          id(pro),
          "پیام آزمایشی: هماهنگی برای انجام این کار نمونه انجام شد.",
          now,
        );
        review.run(workId, id(pro), rating, comment, now);
      },
    );
  }
  const findDemoUser = db.prepare(
    "SELECT id FROM users WHERE name=? AND phone=? AND role=?",
  );
  const demoUsers = new Map(
    people.map(([key, name, phone, role]) => [
      key,
      findDemoUser.get(name, phone, role)?.id,
    ]),
  );
  const existingRequest = db.prepare("SELECT 1 FROM work_requests WHERE id=?");
  const district = db.prepare(
    "INSERT INTO work_request_districts (work,district) VALUES (?,?)",
  );
  const ticket = db.prepare(
    "INSERT INTO support_tickets (id,owner,subject,closed,updated) VALUES (?,?,?,?,?)",
  );
  const ticketMessage = db.prepare(
    "INSERT INTO support_messages (ticket,author,staff,body,created) VALUES (?,?,0,?,?)",
  );
  const ticketRequest = db.prepare(
    "INSERT INTO support_ticket_requests (ticket,work) VALUES (?,?)",
  );
  let added = 0;
  let chats = 0;
  for (const sample of requests) {
    const workId = id(`request-${sample.key}`);
    const threadId = id(`chat-${sample.key}`);
    const ticketId = id(`ticket-${sample.key}`);
    if (existingRequest.get(workId)) continue;
    const customer = demoUsers.get(sample.customer);
    const professional = demoUsers.get(sample.professional);
    if (!customer || (sample.professional && !professional)) {
      throw new Error(`Required demo account missing for ${sample.key}.`);
    }
    const time = Date.parse(now);
    work.run(
      workId,
      customer,
      sample.service,
      sample.title,
      sample.description,
      "تهران",
      now,
      sample.status,
      sample.status === "hired" ? threadId : null,
    );
    district.run(workId, sample.district);
    if (sample.professional) {
      conversation.run(
        threadId,
        workId,
        professional,
        now,
        Number(sample.status === "hired"),
      );
      sample.messages.forEach((body, index) => {
        message.run(
          threadId,
          index % 2 ? professional : customer,
          body,
          new Date(time + index).toISOString(),
        );
      });
      chats++;
    }
    ticket.run(
      ticketId,
      customer,
      sample.ticket.subject,
      Number(Boolean(sample.ticket.closed)),
      time,
    );
    ticketMessage.run(ticketId, customer, sample.ticket.body, time);
    ticketRequest.run(ticketId, workId);
    added++;
  }
  db.exec("COMMIT");
  console.log(
    `Added ${added} sample requests, ${added} linked support tickets and ${chats} two-way chats.`,
  );
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
} finally {
  db.close();
}

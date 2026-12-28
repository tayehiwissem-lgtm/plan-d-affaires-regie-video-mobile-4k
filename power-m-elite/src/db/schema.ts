import { sql } from "drizzle-orm";
import {
  bigint, boolean, customType, date, index, integer, jsonb, pgEnum, pgTable, real, serial, text, timestamp, uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Conventions
 * - Montants : entiers en millièmes de l'unité monétaire (1 DT = 1000 millimes).
 * - Séances : date locale de la salle + minutes depuis minuit, donc aucun décalage de fuseau.
 * - `demo` marque les lignes d'exemple, supprimables d'un coup depuis Paramètres.
 */
const bytea = customType<{ data: Buffer; driverData: Uint8Array }>({
  dataType: () => "bytea",
  toDriver: (v) => v,
  fromDriver: (v) => Buffer.from(v),
});
const money = (n: string) => bigint(n, { mode: "number" });
const ts = (n: string) => timestamp(n, { withTimezone: true, mode: "date" });
const created = () => ts("created_at").notNull().defaultNow();
const demo = () => boolean("demo").notNull().default(false);

export const roleEnum = pgEnum("role", ["admin", "coach", "practitioner", "member"]);
export const serviceEnum = pgEnum("service", ["coaching", "nutrition", "kine", "ice"]);
export const kindEnum = pgEnum("session_kind", ["group", "private", "kine", "ice", "nutrition"]);
export const bookingStatusEnum = pgEnum("booking_status", ["booked", "waitlist", "present", "excused", "unexcused", "cancelled"]);

export type TimeRange = { key: string; label: string; start: number; end: number };

export const settings = pgTable("settings", {
  id: integer("id").primaryKey().default(1),
  gymName: text("gym_name").notNull().default("Power M Elite"),
  managerName: text("manager_name").notNull().default("Coach Malek"),
  address: text("address").notNull().default(""),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  taxId: text("tax_id").notNull().default(""),
  logoFileId: integer("logo_file_id"),
  currencyCode: text("currency_code").notNull().default("TND"),
  currencySymbol: text("currency_symbol").notNull().default("DT"),
  currencyDecimals: integer("currency_decimals").notNull().default(3),
  timezone: text("timezone").notNull().default("Africa/Tunis"),
  phonePrefix: text("phone_prefix").notNull().default("216"),
  countUnexcused: boolean("count_unexcused").notNull().default(true),
  alertDays: integer("alert_days").notNull().default(7),
  urgentDays: integer("urgent_days").notNull().default(3),
  lowSessions: integer("low_sessions").notNull().default(2),
  renewalRate: integer("renewal_rate").notNull().default(70),
  portalEnabled: boolean("portal_enabled").notNull().default(true),
  dayStart: integer("day_start").notNull().default(360),
  dayEnd: integer("day_end").notNull().default(1320),
  timeRanges: jsonb("time_ranges").$type<TimeRange[]>().notNull(),
  paymentMethods: jsonb("payment_methods").$type<string[]>().notNull(),
  iceDurations: jsonb("ice_durations").$type<number[]>().notNull(),
  invoiceFooter: text("invoice_footer").notNull().default(""),
  invoiceSeq: integer("invoice_seq").notNull().default(0),
  receiptSeq: integer("receipt_seq").notNull().default(0),
});

export const files = pgTable("files", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  /** photo | logo | receipt | document — détermine qui peut lire le fichier */
  purpose: text("purpose").notNull(),
  memberId: integer("member_id"),
  data: bytea("data").notNull(),
  uploadedBy: integer("uploaded_by"),
  createdAt: created(),
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  color: text("color").notNull(),
  position: integer("position").notNull().default(0),
  archived: boolean("archived").notNull().default(false),
});

export const members = pgTable("members", {
  id: serial("id").primaryKey(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  birthDate: date("birth_date"),
  photoFileId: integer("photo_file_id").references(() => files.id, { onDelete: "set null" }),
  categoryId: integer("category_id").references(() => categories.id, { onDelete: "restrict" }).notNull(),
  coachingType: text("coaching_type").$type<"group" | "private" | "mixed">().notNull().default("group"),
  /** Clés des plages horaires des paramètres */
  timePrefs: jsonb("time_prefs").$type<string[]>().notNull().default([]),
  timeNote: text("time_note").notNull().default(""),
  /** 1 = lundi … 7 = dimanche */
  dayPrefs: jsonb("day_prefs").$type<number[]>().notNull().default([]),
  objectives: text("objectives").notNull().default(""),
  medicalNotes: text("medical_notes").notNull().default(""),
  nutritionGoal: text("nutrition_goal").notNull().default(""),
  privateNotes: text("private_notes").notNull().default(""),
  joinedOn: date("joined_on").notNull(),
  suspended: boolean("suspended").notNull().default(false),
  archived: boolean("archived").notNull().default(false),
  demo: demo(),
  createdAt: created(),
}, (t) => [index("members_category_idx").on(t.categoryId)]);

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull().default(""),
  role: roleEnum("role").notNull(),
  /** Service du praticien : kine ou nutrition */
  specialty: serviceEnum("specialty"),
  memberId: integer("member_id").references(() => members.id, { onDelete: "cascade" }),
  passwordHash: text("password_hash").notNull(),
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  active: boolean("active").notNull().default(true),
  demo: demo(),
  createdAt: created(),
}, (t) => [uniqueIndex("users_email_idx").on(sql`lower(${t.email})`), uniqueIndex("users_member_idx").on(t.memberId)]);

export const authSessions = pgTable("auth_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  expiresAt: ts("expires_at").notNull(),
});

export const loginAttempts = pgTable("login_attempts", {
  id: serial("id").primaryKey(),
  key: text("key").notNull(),
  at: ts("at").notNull().defaultNow(),
}, (t) => [index("login_attempts_idx").on(t.key, t.at)]);

export const plans = pgTable("plans", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  service: serviceEnum("service").notNull().default("coaching"),
  coachingType: text("coaching_type").$type<"group" | "private" | "any">().notNull().default("any"),
  durationMonths: integer("duration_months").notNull().default(0),
  durationDays: integer("duration_days").notNull().default(0),
  /** null = accès illimité */
  sessions: integer("sessions"),
  price: money("price").notNull(),
  includedIce: integer("included_ice").notNull().default(0),
  includedKine: integer("included_kine").notNull().default(0),
  includesNutrition: boolean("includes_nutrition").notNull().default(false),
  /** null = règle générale des paramètres */
  countUnexcused: boolean("count_unexcused"),
  active: boolean("active").notNull().default(true),
  position: integer("position").notNull().default(0),
});

export const planCategoryPrices = pgTable("plan_category_prices", {
  id: serial("id").primaryKey(),
  planId: integer("plan_id").references(() => plans.id, { onDelete: "cascade" }).notNull(),
  categoryId: integer("category_id").references(() => categories.id, { onDelete: "cascade" }).notNull(),
  price: money("price").notNull(),
}, (t) => [uniqueIndex("plan_category_idx").on(t.planId, t.categoryId)]);

export const subscriptions = pgTable("subscriptions", {
  id: serial("id").primaryKey(),
  memberId: integer("member_id").references(() => members.id, { onDelete: "cascade" }).notNull(),
  planId: integer("plan_id").references(() => plans.id, { onDelete: "set null" }),
  /** Avantage offert par un autre pack */
  parentId: integer("parent_id"),
  name: text("name").notNull(),
  service: serviceEnum("service").notNull(),
  coachingType: text("coaching_type").$type<"group" | "private" | "any">().notNull().default("any"),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  sessionsTotal: integer("sessions_total"),
  price: money("price").notNull().default(0),
  countUnexcused: boolean("count_unexcused").notNull().default(true),
  cancelled: boolean("cancelled").notNull().default(false),
  createdAt: created(),
}, (t) => [index("subscriptions_member_idx").on(t.memberId, t.service)]);

export const freezes = pgTable("freezes", {
  id: serial("id").primaryKey(),
  subscriptionId: integer("subscription_id").references(() => subscriptions.id, { onDelete: "cascade" }).notNull(),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  reason: text("reason").notNull().default(""),
  createdAt: created(),
});

export const spaces = pgTable("spaces", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  kind: text("kind").$type<"room" | "kine" | "ice" | "office">().notNull().default("room"),
  capacity: integer("capacity").notNull().default(10),
  /** Séances simultanées admises (plateau partagé > 1) */
  parallel: integer("parallel").notNull().default(1),
  archived: boolean("archived").notNull().default(false),
});

export const sessions = pgTable("sessions", {
  id: serial("id").primaryKey(),
  kind: kindEnum("kind").notNull(),
  title: text("title").notNull().default(""),
  date: date("date").notNull(),
  startMin: integer("start_min").notNull(),
  duration: integer("duration").notNull(),
  coachId: integer("coach_id").references(() => users.id, { onDelete: "set null" }),
  spaceId: integer("space_id").references(() => spaces.id, { onDelete: "set null" }),
  categoryId: integer("category_id").references(() => categories.id, { onDelete: "set null" }),
  capacity: integer("capacity").notNull(),
  seriesId: text("series_id"),
  notes: text("notes").notNull().default(""),
  demo: demo(),
  createdAt: created(),
}, (t) => [index("sessions_date_idx").on(t.date), index("sessions_series_idx").on(t.seriesId)]);

export const bookings = pgTable("bookings", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id").references(() => sessions.id, { onDelete: "cascade" }).notNull(),
  memberId: integer("member_id").references(() => members.id, { onDelete: "cascade" }).notNull(),
  status: bookingStatusEnum("status").notNull().default("booked"),
  note: text("note").notNull().default(""),
  checkedAt: ts("checked_at"),
  checkedBy: integer("checked_by"),
  createdAt: created(),
}, (t) => [uniqueIndex("bookings_unique_idx").on(t.sessionId, t.memberId), index("bookings_member_idx").on(t.memberId)]);

/** Registre horodaté : le solde d'un pack = total − somme des quantités. */
export const sessionLedger = pgTable("session_ledger", {
  id: serial("id").primaryKey(),
  subscriptionId: integer("subscription_id").references(() => subscriptions.id, { onDelete: "cascade" }).notNull(),
  bookingId: integer("booking_id").references(() => bookings.id, { onDelete: "set null" }),
  quantity: integer("quantity").notNull().default(1),
  usedOn: date("used_on").notNull(),
  label: text("label").notNull().default(""),
  createdBy: integer("created_by"),
  createdAt: created(),
}, (t) => [uniqueIndex("ledger_booking_idx").on(t.bookingId), index("ledger_sub_idx").on(t.subscriptionId)]);

export const bookingRequests = pgTable("booking_requests", {
  id: serial("id").primaryKey(),
  memberId: integer("member_id").references(() => members.id, { onDelete: "cascade" }).notNull(),
  kind: kindEnum("kind").notNull(),
  date: date("date").notNull(),
  startMin: integer("start_min").notNull(),
  message: text("message").notNull().default(""),
  status: text("status").$type<"pending" | "accepted" | "declined" | "cancelled">().notNull().default("pending"),
  reply: text("reply").notNull().default(""),
  sessionId: integer("session_id").references(() => sessions.id, { onDelete: "set null" }),
  createdAt: created(),
});

export const measurements = pgTable("measurements", {
  id: serial("id").primaryKey(),
  memberId: integer("member_id").references(() => members.id, { onDelete: "cascade" }).notNull(),
  date: date("date").notNull(),
  weight: real("weight"),
  height: real("height"),
  bodyFat: real("body_fat"),
  muscle: real("muscle"),
  chest: real("chest"),
  waist: real("waist"),
  hips: real("hips"),
  arm: real("arm"),
  thigh: real("thigh"),
  note: text("note").notNull().default(""),
}, (t) => [index("measurements_member_idx").on(t.memberId, t.date)]);

export const kpis = pgTable("kpis", {
  id: serial("id").primaryKey(),
  /** null = proposé à toutes les catégories */
  categoryId: integer("category_id").references(() => categories.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  unit: text("unit").notNull().default(""),
  higherIsBetter: boolean("higher_is_better").notNull().default(true),
  position: integer("position").notNull().default(0),
});

export const kpiResults = pgTable("kpi_results", {
  id: serial("id").primaryKey(),
  kpiId: integer("kpi_id").references(() => kpis.id, { onDelete: "cascade" }).notNull(),
  memberId: integer("member_id").references(() => members.id, { onDelete: "cascade" }).notNull(),
  date: date("date").notNull(),
  value: real("value").notNull(),
}, (t) => [index("kpi_results_idx").on(t.memberId, t.kpiId, t.date)]);

export const goals = pgTable("goals", {
  id: serial("id").primaryKey(),
  memberId: integer("member_id").references(() => members.id, { onDelete: "cascade" }).notNull(),
  title: text("title").notNull(),
  targetDate: date("target_date"),
  doneOn: date("done_on"),
});

/** progress = évolution/bilan sportif, nutrition = consultation, kine = compte rendu */
export const memberNotes = pgTable("member_notes", {
  id: serial("id").primaryKey(),
  memberId: integer("member_id").references(() => members.id, { onDelete: "cascade" }).notNull(),
  kind: text("kind").$type<"progress" | "nutrition" | "kine">().notNull(),
  date: date("date").notNull(),
  title: text("title").notNull(),
  content: text("content").notNull().default(""),
  recommendations: text("recommendations").notNull().default(""),
  fileId: integer("file_id").references(() => files.id, { onDelete: "set null" }),
  authorId: integer("author_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: created(),
}, (t) => [index("member_notes_idx").on(t.memberId, t.kind)]);

export const invoices = pgTable("invoices", {
  id: serial("id").primaryKey(),
  number: text("number").notNull().unique(),
  memberId: integer("member_id").references(() => members.id, { onDelete: "set null" }),
  subscriptionId: integer("subscription_id").references(() => subscriptions.id, { onDelete: "set null" }),
  /** group | private | nutrition | kine | ice | other */
  activity: text("activity").notNull(),
  label: text("label").notNull(),
  clientName: text("client_name").notNull().default(""),
  date: date("date").notNull(),
  dueDate: date("due_date").notNull(),
  amount: money("amount").notNull(),
  cancelled: boolean("cancelled").notNull().default(false),
  /** Jeton du lien de partage du PDF */
  shareToken: text("share_token").notNull().unique(),
  demo: demo(),
  createdAt: created(),
}, (t) => [index("invoices_date_idx").on(t.date), index("invoices_member_idx").on(t.memberId)]);

export const payments = pgTable("payments", {
  id: serial("id").primaryKey(),
  number: text("number").notNull().unique(),
  invoiceId: integer("invoice_id").references(() => invoices.id, { onDelete: "cascade" }).notNull(),
  date: date("date").notNull(),
  amount: money("amount").notNull(),
  method: text("method").notNull(),
  reference: text("reference").notNull().default(""),
  createdBy: integer("created_by"),
  createdAt: created(),
}, (t) => [index("payments_invoice_idx").on(t.invoiceId), index("payments_date_idx").on(t.date)]);

export const expenseCategories = pgTable("expense_categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  position: integer("position").notNull().default(0),
  archived: boolean("archived").notNull().default(false),
});

export const suppliers = pgTable("suppliers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  notes: text("notes").notNull().default(""),
  demo: demo(),
});

export const recurringExpenses = pgTable("recurring_expenses", {
  id: serial("id").primaryKey(),
  label: text("label").notNull(),
  categoryId: integer("category_id").references(() => expenseCategories.id, { onDelete: "restrict" }).notNull(),
  supplierId: integer("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
  amount: money("amount").notNull(),
  dayOfMonth: integer("day_of_month").notNull().default(1),
  startDate: date("start_date").notNull(),
  endDate: date("end_date"),
  active: boolean("active").notNull().default(true),
  /** Dernière échéance déjà créée : une dépense générée puis supprimée ne réapparaît pas */
  generatedThrough: date("generated_through"),
  demo: demo(),
});

export const expenses = pgTable("expenses", {
  id: serial("id").primaryKey(),
  label: text("label").notNull(),
  categoryId: integer("category_id").references(() => expenseCategories.id, { onDelete: "restrict" }).notNull(),
  supplierId: integer("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
  recurringId: integer("recurring_id").references(() => recurringExpenses.id, { onDelete: "set null" }),
  date: date("date").notNull(),
  dueDate: date("due_date").notNull(),
  amount: money("amount").notNull(),
  paidOn: date("paid_on"),
  method: text("method").notNull().default(""),
  fileId: integer("file_id").references(() => files.id, { onDelete: "set null" }),
  notes: text("notes").notNull().default(""),
  demo: demo(),
  createdAt: created(),
}, (t) => [index("expenses_date_idx").on(t.date), uniqueIndex("expenses_recurring_idx").on(t.recurringId, t.date)]);

export const financings = pgTable("financings", {
  id: serial("id").primaryKey(),
  kind: text("kind").$type<"capital" | "contribution" | "grant" | "loan">().notNull(),
  label: text("label").notNull(),
  source: text("source").notNull().default(""),
  amount: money("amount").notNull(),
  receivedOn: date("received_on").notNull(),
  annualRate: real("annual_rate").notNull().default(0),
  termMonths: integer("term_months").notNull().default(0),
  notes: text("notes").notNull().default(""),
  demo: demo(),
});

export const loanInstallments = pgTable("loan_installments", {
  id: serial("id").primaryKey(),
  financingId: integer("financing_id").references(() => financings.id, { onDelete: "cascade" }).notNull(),
  dueDate: date("due_date").notNull(),
  principal: money("principal").notNull(),
  interest: money("interest").notNull(),
  paidOn: date("paid_on"),
}, (t) => [index("installments_idx").on(t.financingId, t.dueDate)]);

export const investments = pgTable("investments", {
  id: serial("id").primaryKey(),
  label: text("label").notNull(),
  kind: text("kind").notNull().default("Équipement"),
  supplierId: integer("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
  amount: money("amount").notNull(),
  date: date("date").notNull(),
  /** null = achat prévu, pas encore réglé */
  paidOn: date("paid_on"),
  notes: text("notes").notNull().default(""),
  demo: demo(),
});

// The questions that are answered from the gym's live records. Each one runs a fixed query in index.ts.

export type Topic = {
  id: string;
  /** The app page holding the same records. */
  page: string;
  /** What "where did you find that" says the answer came from. */
  source: string;
  asks: string[];
};

const t = (id: string, page: string, source: string, asks: string): Topic => ({ id, page, source, asks: asks.split("|") });

export const TOPICS: Topic[] = [
  t("overview", "/owner/reports", "money, expenses, visits and member counts",
    "how is the gym doing|what is the net profit|how much profit did we make|how is my gym|gym summary|overview of the business|analyse the last 30 days|analyze this month|gym performance|give me a report|how are we doing|how is business"),
  t("members", "/owner/members", "the member list",
    "show members|member list|how many members|all members|member phone numbers|member contacts|member emails|total members|kitne members hai"),
  t("members-active", "/owner/members", "the member list", "active members|how many active members|members with a plan|list active members"),
  t("members-expired", "/owner/members", "the member list", "expired members|whose plan has expired|how many members expired|lapsed members"),
  t("members-frozen", "/owner/members", "the member list", "frozen members|who is frozen|how many memberships are frozen|members on hold"),
  t("expiring", "/owner/dues", "membership end dates",
    "memberships ending soon|which plans are ending|whose plan is expiring|who needs to renew|upcoming renewals|plans expiring this month|kiska plan khatam ho raha hai"),
  t("payments", "/owner/payments", "recorded payments",
    "payments|how much money did we make|todays payments|how much did we collect|money collected today|revenue this month|how much did we earn|cash and upi payments|who paid|recent payments|sales last month|aaj ka collection|kitna paisa aaya"),
  t("dues", "/owner/dues", "unpaid bills",
    "unpaid dues|who owes me money|how much is pending|pending payments|outstanding balance|who has not paid|unpaid bills|unpaid invoices|money to collect|kiska paisa baki hai|kitna udhaar hai"),
  t("visits", "/owner/attendance", "attendance records",
    "who came today|kitne log aaye|how many people came today|visits by member|most regular members|who visits the most|how many visits this month|attendance this week|most active members|footfall|aaj kaun aaya"),
  t("inactive", "/owner/messages", "attendance records and active plans",
    "who stopped coming|who has not come|members not visiting|inactive members|absent members|who has not visited in 30 days|who is not coming|kaun nahi aa raha"),
  t("hours", "/owner/attendance", "arrivals by hour",
    "busy hours|when is the gym busiest|peak time|when is it most crowded|quiet hours|rush hour|sabse zyada bheed kab hoti hai"),
  t("trainers", "/owner/trainers", "trainer clients and fees",
    "how are trainers doing|trainer performance|trainer clients|trainer revenue|personal training earnings|pt fees|my cut from trainers"),
  t("staff", "/owner/team", "this month's staff pay",
    "staff salary this month|how much salary to pay|payroll|staff pay|who was late in staff|staff wages|salary cuts this month"),
  t("complaints", "/owner/complaints", "open complaints",
    "open complaints|any complaints|what are members complaining about|unresolved complaints|koi shikayat hai"),
  t("equipment", "/owner/equipment", "open equipment problems",
    "broken machines|which machine needs repair|equipment problems|open equipment issues|what is not working|kaunsi machine kharab hai"),
  t("expenses", "/owner/expenses", "recorded expenses",
    "expenses|how much did we spend|expenses this month|spending last month|what did we spend on|total cost|kitna kharcha hua"),
  t("registrations", "/owner/registrations", "registration forms",
    "who joined this month|new members|new registrations|recent sign ups|how many joined|admissions this month|pending applications"),
  t("birthdays", "/owner/members", "members' dates of birth",
    "birthdays this month|which members have birthdays|whose birthday is it|upcoming birthdays|birthday list|kiska birthday hai"),
  t("health", "/owner/members", "members' health forms",
    "members with health notes|who has injuries|members with medical conditions|health conditions of members|who is on medication|who has joint pain|anyone with allergies|who has allergies|members with allergies|who has had surgery"),
];

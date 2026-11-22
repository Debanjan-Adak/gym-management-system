// Gym fingerprint door: ESP32 + UART fingerprint sensor (R307 / R503 / AS608 / ZFM family).
// STARTING POINT, NOT YET RUN ON A REAL BOARD. Read hardware/README.md first.
//
// Libraries (Arduino IDE > Tools > Manage Libraries):
//   - ArduinoJson (v7)                 by Benoit Blanchon
//   - Adafruit Fingerprint Sensor Library  by Adafruit
// Board package: "esp32" by Espressif (Boards Manager). Board: "ESP32 Dev Module".
//
// What the server expects (README sections 4 to 7):
//   boot                 GET  /hardware-members        full list -> local DB (id, name, status a/b/f/e, in, tlli)
//   finger matched       POST /hardware-attendance-events {"user_id":"7","date":"YYYY-MM-DD","time":"HH:MM:SS"}
//   REGISTER button      GET  /hardware-enrollment -> delete template at id -> enroll at id -> POST {"user_id":id}
//                        enroll failed -> POST {"user_id":id,"action":"cancel"}
//   every 5 minutes      POST /hardware-device-heartbeat
//   EVERY 200 reply carries "multi", "changes" and "removed": apply them to the local DB (applySync()).
// Never send or store fingerprint images or templates anywhere: only the slot number (0 to 999).

#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <ArduinoJson.h>
#include <Adafruit_Fingerprint.h>
#include <LittleFS.h>
#include <time.h>

// ---------------------------------------------------------------- settings (put real values in, never commit them)
const char* WIFI_SSID     = "your-wifi";
const char* WIFI_PASS     = "your-wifi-password";
const char* FUNCTIONS     = "https://lwefplxpreykiqqrttul.supabase.co/functions/v1";
const char* DEVICE_ID     = "door-1";
const char* DEVICE_SECRET = "paste-the-secret-shown-once-in-the-app";

const int REGISTER_PIN = 0;   // REGISTER push button to GND (GPIO0 is the BOOT button on most dev boards)
const int RELAY_PIN    = 23;  // door lock relay (optional). Set to -1 if there is no relay.
const int FP_RX = 16;         // ESP32 RX2  <- sensor TX
const int FP_TX = 17;         // ESP32 TX2  -> sensor RX
const uint32_t FP_BAUD = 57600;

const unsigned long HEARTBEAT_EVERY_MS = 5UL * 60UL * 1000UL;
const unsigned long FULL_LIST_EVERY_MS = 60UL * 60UL * 1000UL;  // full refresh hourly; changes arrive with every reply

// ---------------------------------------------------------------- local DB (index = fingerprint id 0..999)
struct Person { bool known; char status; bool inside; char name[25]; };
Person db[1000];
int multiEntries = 1;  // 1 = more than one visit a day allowed, 0 = one visit a day

HardwareSerial fpSerial(2);
Adafruit_Fingerprint finger(&fpSerial);
unsigned long lastHeartbeat = 0, lastFullList = 0;

void showText(const String& a, const String& b = "") { Serial.println(a + (b.length() ? " | " + b : "")); }  // replace with your display
void openDoor() { if (RELAY_PIN < 0) return; digitalWrite(RELAY_PIN, HIGH); delay(3000); digitalWrite(RELAY_PIN, LOW); }

// ---------------------------------------------------------------- persistence (survives reboot without Wi-Fi)
void saveDb() {
  File f = LittleFS.open("/db.bin", "w");
  if (!f) return;
  f.write((uint8_t*)&multiEntries, sizeof(multiEntries));
  f.write((uint8_t*)db, sizeof(db));
  f.close();
}
void loadDb() {
  File f = LittleFS.open("/db.bin", "r");
  if (!f) return;
  f.read((uint8_t*)&multiEntries, sizeof(multiEntries));
  f.read((uint8_t*)db, sizeof(db));
  f.close();
}

// Offline taps: one line per tap "id,YYYY-MM-DD,HH:MM:SS". Re-sending the same id+date+time is safe (the server
// recognises it as the same tap), so the line is deleted only after a 200.
void queueTap(int id, const String& date, const String& time) {
  File f = LittleFS.open("/pending.txt", "a");
  if (!f) return;
  f.printf("%d,%s,%s\n", id, date.c_str(), time.c_str());
  f.close();
}

// ---------------------------------------------------------------- clock (India time from NTP)
bool clockReady() { return time(nullptr) > 1700000000; }
void nowIst(String& date, String& hms) {
  struct tm t; time_t now = time(nullptr); localtime_r(&now, &t);
  char d[11], h[9];
  strftime(d, sizeof d, "%Y-%m-%d", &t); strftime(h, sizeof h, "%H:%M:%S", &t);
  date = d; hms = h;
}

// ---------------------------------------------------------------- HTTP
int request(const char* method, const String& path, const String& body, String& reply) {
  if (WiFi.status() != WL_CONNECTED) return -1;
  WiFiClientSecure client;
  client.setInsecure();  // testing only. Production: client.setCACert(ROOT_CA) (README section 10).
  HTTPClient http;
  http.setTimeout(8000);
  http.begin(client, String(FUNCTIONS) + path);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-id", DEVICE_ID);
  http.addHeader("x-device-secret", DEVICE_SECRET);
  int code = strcmp(method, "GET") == 0 ? http.GET() : http.POST(body);
  reply = code > 0 ? http.getString() : "";
  http.end();
  return code;  // below 0: no connection
}

// Every 200 reply: { multi, changes:[{id,name,status}], removed:[ids] }
void applySync(JsonDocument& doc) {
  bool dirty = false;
  if (!doc["multi"].isNull()) { multiEntries = doc["multi"].as<int>(); dirty = true; }
  for (JsonObject c : doc["changes"].as<JsonArray>()) {
    int id = c["id"] | -1;
    if (id < 0 || id > 999) continue;
    db[id].known = true;
    db[id].status = (c["status"] | "a")[0];
    strlcpy(db[id].name, c["name"] | "", sizeof(db[id].name));
    dirty = true;
  }
  for (JsonVariant v : doc["removed"].as<JsonArray>()) {
    int id = v.as<int>();
    if (id < 0 || id > 999) continue;
    db[id].known = false;
    finger.deleteModel(id);  // the server says nobody uses this id any more
    dirty = true;
  }
  if (dirty) saveDb();
}

// Boot: full list. On ANY failure keep the saved copy and delete nothing.
void fetchMembers() {
  String reply;
  int code = request("GET", "/hardware-members", "", reply);
  if (code == 403) { showText("Device disabled"); return; }
  if (code != 200) return;
  JsonDocument doc;
  if (deserializeJson(doc, reply) || !doc["ok"].as<bool>()) return;
  for (int i = 0; i < 1000; i++) db[i].known = false;
  for (JsonObject m : doc["members"].as<JsonArray>()) {
    int id = m["id"] | -1;
    if (id < 0 || id > 999) continue;
    db[id].known = true;
    db[id].status = (m["status"] | "a")[0];
    db[id].inside = m["in"] | false;
    strlcpy(db[id].name, m["name"] | "", sizeof(db[id].name));
  }
  applySync(doc);  // also deletes templates listed in "removed"
  saveDb();
  lastFullList = millis();
}

// Returns true when the server answered 200 (the tap is recorded, accepted or not).
bool sendTap(int id, const String& date, const String& time, bool live) {
  String reply;
  String body = "{\"user_id\":\"" + String(id) + "\",\"date\":\"" + date + "\",\"time\":\"" + time + "\"}";
  int code = request("POST", "/hardware-attendance-events", body, reply);
  if (code == 403) { if (live) showText("Device disabled"); return true; }  // don't keep retrying
  if (code == 400 || code == 401 || code == 409 || code == 422) { Serial.printf("tap dropped, HTTP %d %s\n", code, reply.c_str()); return true; }
  if (code != 200) return false;  // 500 or no connection: keep it
  JsonDocument doc;
  if (deserializeJson(doc, reply)) return true;
  applySync(doc);
  if (!live) return true;
  String status = doc["status"] | "";
  String reason = doc["reason"] | "";
  if (status == "PROCESSED") {
    bool entry = String(doc["event_type"] | "") == "ENTRY";
    db[id].inside = entry;
    showText(entry ? "Welcome" : "Goodbye", db[id].name);
    openDoor();
  } else if (reason == "membership_expired")     showText("Membership expired", db[id].name);
  else if (reason == "membership_frozen")        showText("Membership frozen", db[id].name);
  else if (reason == "already_visited_today")    showText("Already visited today", db[id].name);
  else if (reason == "unknown_member_identifier") showText("Not registered");
  else if (reason == "not_an_active_member_or_trainer") showText("Blocked", "See front desk");
  else if (reason == "too_soon")                 { /* second tap within 10 s: ignore silently */ }
  else showText("Not allowed", reason);
  return true;
}

void flushPending() {
  if (!LittleFS.exists("/pending.txt") || WiFi.status() != WL_CONNECTED) return;
  File in = LittleFS.open("/pending.txt", "r");
  String keep;
  while (in.available()) {
    String line = in.readStringUntil('\n'); line.trim();
    if (!line.length()) continue;
    int a = line.indexOf(','), b = line.indexOf(',', a + 1);
    if (a < 0 || b < 0) continue;
    if (!sendTap(line.substring(0, a).toInt(), line.substring(a + 1, b), line.substring(b + 1), false)) keep += line + "\n";
  }
  in.close();
  if (keep.length()) { File out = LittleFS.open("/pending.txt", "w"); out.print(keep); out.close(); }
  else LittleFS.remove("/pending.txt");
}

void onFinger(int id) {
  String date, hms;
  nowIst(date, hms);
  if (WiFi.status() == WL_CONNECTED && sendTap(id, date, hms, true)) return;
  // Offline: decide from the local DB, keep the tap, send it later.
  queueTap(id, date, hms);
  char s = db[id].known ? db[id].status : '?';
  if (s == 'a') { showText("Welcome", db[id].name); openDoor(); }
  else if (s == 'b') showText("Blocked", "See front desk");
  else if (s == 'f') showText("Membership frozen", db[id].name);
  else if (s == 'e') showText("Membership expired", db[id].name);  // the owner decides if expired may enter: adjust
  else showText("Not registered");
}

// ---------------------------------------------------------------- enrolling (Adafruit library calls)
bool captureTo(uint8_t slot) {  // slot 1 or 2 in the sensor's buffer
  unsigned long until = millis() + 15000;
  while (finger.getImage() != FINGERPRINT_OK) { if (millis() > until) return false; delay(50); }
  return finger.image2Tz(slot) == FINGERPRINT_OK;
}
bool enrollFinger(int id) {
  showText("Place finger", String("ID ") + id);
  if (!captureTo(1)) return false;
  showText("Lift finger");
  delay(1500);
  while (finger.getImage() != FINGERPRINT_NOFINGER) delay(50);
  showText("Place same finger again");
  if (!captureTo(2)) return false;
  if (finger.createModel() != FINGERPRINT_OK) return false;     // the two scans did not match
  return finger.storeModel(id) == FINGERPRINT_OK;               // id must be inside the sensor's capacity
}

void registerNext() {
  String reply;
  int code = request("GET", "/hardware-enrollment", "", reply);
  if (code == 403) { showText("Device disabled"); return; }
  if (code == 409) { showText("No free ID", "Tell the owner"); return; }
  if (code != 200) { showText("No connection"); return; }
  JsonDocument doc;
  if (deserializeJson(doc, reply)) return;
  applySync(doc);
  if (doc["id"].isNull()) { showText("Nobody waiting"); return; }
  int id = doc["id"].as<int>();
  showText(String("ID ") + id, doc["name"] | "");

  finger.deleteModel(id);  // ALWAYS: the id may have belonged to someone before (recycled)
  if (enrollFinger(id)) {
    code = request("POST", "/hardware-enrollment", "{\"user_id\":" + String(id) + "}", reply);
    JsonDocument ack;
    if (code == 200 && !deserializeJson(ack, reply)) {
      applySync(ack);  // the new person arrives here as status "a"
      showText(String(ack["status"] | "") == "LINKED" ? "Registered" : "Saved", String("ID ") + id);
    } else {
      // Finger is stored but the server did not hear it: send the same ACK again later (it is safe to repeat).
      showText("Saved, not sent", "Press REGISTER again");
    }
  } else {
    finger.deleteModel(id);
    request("POST", "/hardware-enrollment", "{\"user_id\":" + String(id) + ",\"action\":\"cancel\"}", reply);
    showText("Cancelled", "Try again");
  }
}

// ---------------------------------------------------------------- setup / loop
void setup() {
  Serial.begin(115200);
  pinMode(REGISTER_PIN, INPUT_PULLUP);
  if (RELAY_PIN >= 0) { pinMode(RELAY_PIN, OUTPUT); digitalWrite(RELAY_PIN, LOW); }
  LittleFS.begin(true);
  loadDb();

  fpSerial.begin(FP_BAUD, SERIAL_8N1, FP_RX, FP_TX);
  finger.begin(FP_BAUD);
  if (!finger.verifyPassword()) showText("Sensor not found", "Check wiring");
  finger.getParameters();
  Serial.printf("sensor capacity: %d templates\n", finger.capacity);  // must cover the ids you use (README 9.4)

  WiFi.begin(WIFI_SSID, WIFI_PASS);
  for (int i = 0; i < 60 && WiFi.status() != WL_CONNECTED; i++) delay(250);
  configTzTime("IST-5:30", "pool.ntp.org", "time.google.com");  // India time, no daylight saving
  for (int i = 0; i < 40 && !clockReady(); i++) delay(250);
  fetchMembers();
  flushPending();
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) WiFi.reconnect();
  if (millis() - lastHeartbeat > HEARTBEAT_EVERY_MS) {
    String reply; JsonDocument doc;
    if (request("POST", "/hardware-device-heartbeat", "{}", reply) == 200 && !deserializeJson(doc, reply)) applySync(doc);
    flushPending();
    lastHeartbeat = millis();
  }
  if (millis() - lastFullList > FULL_LIST_EVERY_MS) fetchMembers();
  if (digitalRead(REGISTER_PIN) == LOW) { registerNext(); delay(500); }

  if (finger.getImage() == FINGERPRINT_OK && finger.image2Tz() == FINGERPRINT_OK && finger.fingerSearch() == FINGERPRINT_OK) {
    int id = finger.fingerID;
    if (id >= 0 && id <= 999) onFinger(id);
    delay(1500);  // the server also ignores the same person twice within 10 seconds
  }
  delay(50);
}

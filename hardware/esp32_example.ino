// EXAMPLE ONLY, UNTESTED: what the ESP32 side of the flow looks like. It has never run on a real board.
// Fingerprint reader -> ESP32 -> HTTPS. The server decides IN or OUT (first tap in, next tap out).
// Needs the ArduinoJson library (v7). Adapt the four sensor functions at the top to your sensor library.
// We never send or store fingerprint data: only the number (1 to 999) the reader binds to a finger.
//
// Flow:
//   boot + every 10 minutes : GET hardware-members  -> keep a copy (name + access) for the screen
//   finger matched         : POST hardware-attendance-events {user_id}
//   REGISTER button        : GET hardware-enrollment -> delete model at id -> enroll -> POST {user_id}
//                            on failure: POST {user_id, action:"cancel"}

#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <ArduinoJson.h>

const char* WIFI_SSID     = "your-wifi";
const char* WIFI_PASS     = "your-password";
const char* FUNCTIONS     = "https://lwefplxpreykiqqrttul.supabase.co/functions/v1";
const char* DEVICE_ID     = "door-1";
const char* DEVICE_SECRET = "paste-the-secret-from-the-app-here";  // keep it out of source control
const int   REGISTER_PIN  = 0;  // the REGISTER button
const unsigned long MEMBERS_EVERY_MS = 10UL * 60UL * 1000UL;

// ---- Sensor and screen: replace with your library calls ----
int readFingerprintUserId() { return -1; }       // matched id (1..999), or -1 when no match
bool deleteModel(int id) { return true; }         // delete the stored template at this id
bool enrollFinger(int id) { return false; }       // guide the person through enrolling at this id
void showText(const String& line1, const String& line2 = "") { Serial.println(line1 + " | " + line2); }

// ---- Cached member list (from the last good download) ----
struct Member { bool known; bool access; char name[25]; };
Member members[1000];  // index = fingerprint id
bool haveMemberList = false;
unsigned long lastMembersAt = 0;

int request(const char* method, const String& path, const String& body, String& reply) {
  WiFiClientSecure client;
  client.setInsecure();  // for a demo. In production load the root CA with client.setCACert(...).
  HTTPClient http;
  http.begin(client, String(FUNCTIONS) + path);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-id", DEVICE_ID);
  http.addHeader("x-device-secret", DEVICE_SECRET);
  int code = String(method) == "GET" ? http.GET() : http.POST(body);
  reply = code > 0 ? http.getString() : "";
  http.end();
  return code;  // -1 or below: no connection
}

// Download the full list. On ANY failure keep the old copy and delete nothing.
void fetchMembers() {
  String reply;
  int code = request("GET", "/hardware-members", "", reply);
  if (code == 403) { showText("Device disabled"); return; }
  if (code != 200) return;
  JsonDocument doc;
  if (deserializeJson(doc, reply) || !doc["ok"].as<bool>()) return;

  for (int i = 0; i < 1000; i++) members[i].known = false;
  for (JsonObject m : doc["members"].as<JsonArray>()) {
    int id = m["id"] | 0;
    if (id < 1 || id > 999) continue;
    members[id].known = true;
    members[id].access = m["access"] | true;
    strlcpy(members[id].name, m["name"] | "", sizeof(members[id].name));
  }
  // Only ids the server lists in "remove" may be deleted. A missing id is NOT a reason to delete.
  for (JsonVariant v : doc["remove"].as<JsonArray>()) {
    int id = v.as<int>();
    if (id >= 1 && id <= 999) deleteModel(id);
  }
  haveMemberList = true;
}

void sendTap(int userId) {
  if (haveMemberList && members[userId].known && !members[userId].access) showText("Membership expired");
  else if (haveMemberList && members[userId].known) showText(members[userId].name);
  // Always send the tap: the server decides, and EXIT is never blocked.
  // If the ESP32 has NTP time, add ,"timestamp":<unix seconds> so a retried tap is recognised as the same tap.
  String reply;
  int code = request("POST", "/hardware-attendance-events", "{\"user_id\":\"" + String(userId) + "\"}", reply);
  if (code == 403) { showText("Device disabled"); return; }
  if (code != 200) { Serial.println("tap failed, keep it and retry later"); return; }
  JsonDocument doc;
  if (!deserializeJson(doc, reply) && String(doc["reason"] | "") == "membership_expired") showText("Membership expired");
}

void registerNext() {
  String reply;
  int code = request("GET", "/hardware-enrollment", "", reply);
  if (code == 403) { showText("Device disabled"); return; }
  if (code == 409) { showText("No free ID", "Tell the owner"); return; }
  if (code != 200) { showText("No connection"); return; }
  JsonDocument doc;
  if (deserializeJson(doc, reply)) return;
  if (doc["id"].isNull()) { showText("Nobody waiting"); return; }
  int id = doc["id"].as<int>();
  showText(String("ID ") + id, doc["name"] | "");

  deleteModel(id);  // the id may have belonged to someone else before
  if (enrollFinger(id)) {
    request("POST", "/hardware-enrollment", "{\"user_id\":" + String(id) + "}", reply);
    showText("Saved", String("ID ") + id);
    fetchMembers();
  } else {
    deleteModel(id);
    request("POST", "/hardware-enrollment", "{\"user_id\":" + String(id) + ",\"action\":\"cancel\"}", reply);
    showText("Cancelled", "Try again");
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(REGISTER_PIN, INPUT_PULLUP);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) delay(300);
  fetchMembers();
  lastMembersAt = millis();
}

void loop() {
  if (millis() - lastMembersAt > MEMBERS_EVERY_MS) { fetchMembers(); lastMembersAt = millis(); }
  if (digitalRead(REGISTER_PIN) == LOW) { registerNext(); delay(500); }
  int id = readFingerprintUserId();
  if (id >= 1 && id <= 999) {
    sendTap(id);
    delay(1500);  // the server ignores a second tap by the same person within 10 seconds
  }
  delay(100);
}

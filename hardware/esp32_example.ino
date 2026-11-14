// EXAMPLE ONLY, UNTESTED: what the ESP32 side of the flow looks like.
// Fingerprint reader -> ESP32 -> one HTTPS POST per tap. The server decides IN or OUT (first tap in, next tap out).
// Adapt the fingerprint-reading part to your sensor library; this sketch assumes a function that returns the
// matched user id (or -1 when there is no match).

#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>

const char* WIFI_SSID   = "your-wifi";
const char* WIFI_PASS   = "your-password";
const char* FUNCTIONS   = "https://lwefplxpreykiqqrttul.supabase.co/functions/v1";
const char* DEVICE_ID   = "gym-door-1";
const char* DEVICE_SECRET = "paste-the-secret-from-the-app-here";  // keep it out of source control

int readFingerprintUserId() {
  // TODO: call your fingerprint sensor library here. Return the matched user id, or -1.
  return -1;
}

bool sendTap(int userId) {
  WiFiClientSecure client;
  client.setInsecure();  // for a demo. In production load the root CA with client.setCACert(...).
  HTTPClient http;
  http.begin(client, String(FUNCTIONS) + "/hardware-attendance-events");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-id", DEVICE_ID);
  http.addHeader("x-device-secret", DEVICE_SECRET);
  // "timestamp" is optional (omit it and the server time is used). If the ESP32 has NTP time, send it so a
  // retried tap is recognised as the same tap:  ,"timestamp":<unix seconds>
  int code = http.POST("{\"user_id\":\"" + String(userId) + "\"}");
  http.end();
  return code == 200;  // 200 = received (even if logged as REJECTED). Anything else: keep the tap and retry later.
}

void setup() {
  Serial.begin(115200);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) delay(300);
}

void loop() {
  int id = readFingerprintUserId();
  if (id >= 0) {
    Serial.println(sendTap(id) ? "tap sent" : "tap failed, will retry");
    delay(1500);  // the server ignores a second tap by the same person within 10 seconds
  }
  delay(100);
}

#pragma once

#include <WiFi.h>
#include <esp_random.h>
#include <freertos/FreeRTOS.h>
#include <freertos/queue.h>
#include <mbedtls/md.h>
#include <mqtt_client.h>
#include <string.h>

#include "RoomLogic.h"

#ifndef MIRA_MQTT_URI
#define MIRA_MQTT_URI "mqtt://broker.emqx.io:1883"
#endif

namespace mira {

// MQTT carries only demo status and signed requests. Booking decisions stay
// on the Arduino loop, alongside the Serial commands and camera sampling.
class BoardLink {
 public:
  void begin() {
    if (!key_[0]) {
      WiFi.mode(WIFI_STA);
      WiFi.begin("Velxio-GUEST", nullptr, 6);
      randomHex(key_, 16);
      char channel[65];
      if (!sign("mira-topic-v1", channel)) return;
      snprintf(requestTopic_, sizeof(requestTopic_), "mira-demo/v1/%.32s/request", channel);
      snprintf(replyTopic_, sizeof(replyTopic_), "mira-demo/v1/%.32s/reply", channel);
      Serial.println("Joining Velxio-GUEST for the Mira demo link.");
    }
    Serial.printf("Mira pairing code: %s\n", key_);
  }

  void poll(nexus::Booking& booking, nexus::Occupancy occupancy, bool camera, int soundLevel) {
    if (client_ == nullptr) {
      if (requestTopic_[0] && WiFi.status() == WL_CONNECTED && millis() - lastStart_ >= 1000) {
        lastStart_ = millis();
        startMqtt();
      }
      return;
    }
    updateChallenge(booking.state(), occupancy);
    Request request{};
    if (xQueueReceive(requests_, &request, 0) != pdTRUE) return;

    char* signature = strrchr(request.text, ' ');
    if (signature == nullptr) return;
    *signature++ = '\0';
    char expected[65];
    if (!sign(request.text, expected) || !validSignature(signature, expected)) return;

    char action, id[17], proof[17], extra;
    if (sscanf(request.text, "%c %16[0-9a-f] %16[0-9a-f] %c", &action, id, proof, &extra) != 3 ||
        strlen(id) != 16 || (action != 'q' && action != 'c')) return;

    const char* result = "status";
    if (action == 'c') {
      const bool current = strcmp(proof, challenge_) == 0;
      const bool claimed = current && booking.claim(occupancy);
      if (claimed) {
        Serial.println("Claim confirmed through Mira. O.1.09 is booked for Lena.");
        result = "accepted";
      } else {
        result = current ? "refused" : "changed";
      }
      // A claim request can only use the challenge once, even if it failed.
      if (current) rotateChallenge();
      lastBooking_ = booking.state();
    }

    char payload[192];
    const int size = snprintf(payload, sizeof(payload), "%s %s %s %s %s %s %d", id,
                              bookingCode(booking.state()), occupancyCode(occupancy),
                              camera ? "camera" : "serial", result, challenge_, soundLevel);
    char signatureHex[65];
    if (size < 0 || static_cast<size_t>(size) + sizeof(signatureHex) >= sizeof(payload) ||
        !sign(payload, signatureHex)) return;
    snprintf(payload + size, sizeof(payload) - size, " %s", signatureHex);
    esp_mqtt_client_enqueue(client_, replyTopic_, payload, 0, 0, 0, true);
  }

 private:
  struct Request { char text[128]; };
  QueueHandle_t requests_ = nullptr;
  esp_mqtt_client_handle_t client_ = nullptr;
  char key_[33]{};
  char requestTopic_[60]{};
  char replyTopic_[60]{};
  char challenge_[17]{};
  uint32_t challengeAt_ = 0;
  uint32_t lastStart_ = 0;
  nexus::BookingState lastBooking_ = nexus::BookingState::Reserved;
  nexus::Occupancy lastOccupancy_ = nexus::Occupancy::Unknown;

  void startMqtt() {
    if (requests_ == nullptr) requests_ = xQueueCreate(6, sizeof(Request));
    if (requests_ == nullptr) return;
    esp_mqtt_client_config_t config{};
    config.broker.address.uri = MIRA_MQTT_URI;
    config.network.timeout_ms = 3000;
    config.session.keepalive = 20;
    config.outbox.limit = 2048;
    client_ = esp_mqtt_client_init(&config);
    if (client_ == nullptr) return;
    if (esp_mqtt_client_register_event(client_, MQTT_EVENT_ANY, onEvent, this) != ESP_OK ||
        esp_mqtt_client_start(client_) != ESP_OK) {
      esp_mqtt_client_destroy(client_);
      client_ = nullptr;
      Serial.println("Could not start the Mira board link.");
    }
  }

  static void hex(const uint8_t* bytes, size_t length, char* out) {
    constexpr char digits[] = "0123456789abcdef";
    for (size_t i = 0; i < length; ++i) {
      out[2 * i] = digits[bytes[i] >> 4];
      out[2 * i + 1] = digits[bytes[i] & 0x0f];
    }
    out[2 * length] = '\0';
  }

  static void randomHex(char* out, size_t length) {
    uint8_t bytes[16];
    esp_fill_random(bytes, length);
    hex(bytes, length, out);
  }

  bool sign(const char* text, char* out) const {
    uint8_t digest[32];
    const auto* sha256 = mbedtls_md_info_from_type(MBEDTLS_MD_SHA256);
    if (mbedtls_md_hmac(sha256, reinterpret_cast<const uint8_t*>(key_), strlen(key_),
                        reinterpret_cast<const uint8_t*>(text), strlen(text), digest) != 0) return false;
    hex(digest, sizeof(digest), out);
    return true;
  }

  static bool validSignature(const char* actual, const char* expected) {
    if (strlen(actual) != 64) return false;
    unsigned difference = 0;
    for (size_t i = 0; i < 64; ++i) difference |= actual[i] ^ expected[i];
    return difference == 0;
  }

  void rotateChallenge() {
    randomHex(challenge_, 8);
    challengeAt_ = millis();
  }

  void updateChallenge(nexus::BookingState state, nexus::Occupancy occupancy) {
    if (state != lastBooking_ || occupancy != lastOccupancy_ || !challenge_[0] ||
        millis() - challengeAt_ >= 15000) rotateChallenge();
    lastBooking_ = state;
    lastOccupancy_ = occupancy;
  }

  static void onEvent(void* context, esp_event_base_t, int32_t type, void* data) {
    auto& link = *static_cast<BoardLink*>(context);
    const auto event = static_cast<esp_mqtt_event_handle_t>(data);
    if (type == MQTT_EVENT_CONNECTED) {
      esp_mqtt_client_subscribe(event->client, link.requestTopic_, 0);
    } else if (type == MQTT_EVENT_SUBSCRIBED) {
      Serial.println("Mira board link ready.");
    } else if (type == MQTT_EVENT_DATA) {
      Request request{};
      if (event->retain || event->current_data_offset != 0 || event->data_len != event->total_data_len ||
          event->topic_len != static_cast<int>(strlen(link.requestTopic_)) ||
          memcmp(event->topic, link.requestTopic_, event->topic_len) != 0 ||
          event->data_len <= 0 || static_cast<size_t>(event->data_len) >= sizeof(request.text)) return;
      memcpy(request.text, event->data, event->data_len);
      xQueueSend(link.requests_, &request, 0);
    }
  }

  static const char* bookingCode(nexus::BookingState state) {
    switch (state) {
      case nexus::BookingState::Reserved: return "reserved";
      case nexus::BookingState::Grace: return "grace";
      case nexus::BookingState::Confirmed: return "confirmed";
      case nexus::BookingState::Released: return "released";
      case nexus::BookingState::Claimed: return "claimed";
    }
    return "reserved";
  }

  static const char* occupancyCode(nexus::Occupancy occupancy) {
    if (occupancy == nexus::Occupancy::Empty) return "empty";
    if (occupancy == nexus::Occupancy::Occupied) return "occupied";
    return "unknown";
  }
};

}  // namespace mira

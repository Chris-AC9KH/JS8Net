#pragma once
#include <memory>
#include <string>
#include <vector>
#include "js8core/audio.hpp"

namespace js8net {

struct SimpleAudioDevice {
  std::string id;
  std::string name;
  bool is_default = false;
};

std::vector<SimpleAudioDevice> list_capture_devices();
std::vector<SimpleAudioDevice> list_playback_devices();

std::unique_ptr<js8core::AudioInput> make_miniaudio_input(std::string device_name_hint = "");
std::unique_ptr<js8core::AudioOutput> make_miniaudio_output(std::string device_name_hint = "");

}  // namespace js8net

#pragma once
#include <memory>
#include <string>
#include <vector>
#include "js8core/rig.hpp"

namespace js8net {

struct HamlibConfig {
  int rig_model = 2;
  std::string port = "127.0.0.1:4532";
  int baud_rate = 38400;
  int poll_interval_ms = 500;
};

std::unique_ptr<js8core::RigControl> make_hamlib_rig(HamlibConfig config);

}  // namespace js8net

namespace js8net {
struct SimpleRigModel {
  int id = 0;
  std::string mfg;
  std::string model;
};
std::vector<SimpleRigModel> list_rig_models();
}  // namespace js8net

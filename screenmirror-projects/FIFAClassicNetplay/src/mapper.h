#pragma once
#include <string>

// Creates a dedicated netplay mapper from an existing DOSBox mapper.
// It does not modify the user's original mapper.
bool create_netplay_mapper(const std::string& source_mapper,
                           const std::string& output_mapper,
                           std::string& error);

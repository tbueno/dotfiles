{ config, lib, ... }:

let
  sourceDir = "${config.home.homeDirectory}/dev/dotfiles/config/herdr-app";
  paths = [
    "keys.json"
    "programs.json"
    "settings.json"
    "layouts/main-copy.json"
    # Herdr resolves relative imports within each mod's real directory.
    "mods/tuxedo"
    "mods/ci-dash"
    "mods/agent-usage"
  ];
in
{
  xdg.configFile = builtins.listToAttrs (map (path: lib.nameValuePair "herdr-app/${path}" {
    source = config.lib.file.mkOutOfStoreSymlink "${sourceDir}/${path}";
  }) paths);
}

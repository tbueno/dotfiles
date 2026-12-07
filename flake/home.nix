{ config, pkgs, ... }:
{
  imports = [
    ./programs/claude-zellij-whip.nix
    ./programs/git.nix
    ./programs/herdr.nix
    ./programs/neovim.nix
    ./programs/wezterm.nix
    ./programs/zellij.nix
    ./programs/zsh.nix
    ./dotfiles/dotfiles.nix
  ];

  programs.home-manager.enable = true;

  home = {
    sessionPath = [
      "$HOME/dev/dotfiles/bin"
      "$HOME/.local/bin"
    ];
  };
}

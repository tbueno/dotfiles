# dotfiles
Set of instructions and configurations to setup my personal development macbook machines.


## Manual steps

[camp](https://github.com/tbueno/camp) is used to manage my development environment, so the project should be downloaded and installed manually after the `./scripts/install` is executed.

Run `camp env bootstrap` to install the foundation tools, and then `camp env rebuild` to install the rest of the development environment.

### Restore Herdr

1. Check out the dotfiles at `~/dev/dotfiles` and open Herdr once. With the app open, run the upstream installer **before** the first `camp env rebuild`. The installer edits the active layout and `keys.json`, installs the `herdr-nvim` and `herdr-nvim-header` mods, and writes their compiled runtime under `~/.local/share/herdr-nvim/app/`. The installed Apple Silicon binary matches [herdr-nvim v1.3.1](https://github.com/ChmaraX/herdr-nvim/releases/tag/v1.3.1).

   ```sh
   curl -fsSL https://raw.githubusercontent.com/ChmaraX/herdr-nvim/v1.3.1/install.sh | sh -s -- --app --version v1.3.1
   ```

2. Quit Herdr, run `camp env rebuild`, then reopen Herdr and select the saved layout:

   ```sh
   herdr-app do layout.switch --name main-copy
   ```

   Home Manager links the three custom mod directories, `layouts/main-copy.json`, `keys.json`, `programs.json`, and `settings.json` from `config/herdr-app/` into `~/.config/herdr-app/`. For an optional machine backup of panel sizes and other UI adjustments, save `~/.config/herdr-app/layouts/.state/` separately and restore it while Herdr is closed.

3. Restore your own `~/dev/todo.txt` separately. The Tuxedo palette entry runs `/opt/homebrew/bin/tuxedo /Users/bueno/dev/todo.txt`. If either path differs, update `mods/tuxedo/mod.json`. Agent Usage resolves the collector's absolute Node path from the home directory in both `mods/agent-usage/main.js` and `glance.js`. Install asdf Node 22.23.5 at `~/.asdf/installs/nodejs/22.23.5/bin/node` (currently `/Users/bueno/.asdf/installs/nodejs/22.23.5/bin/node`), or update both files.


## Setup

Setup homebrew and activate it in the current shell session:

````bash
/usr/bin/ruby -e "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/master/install)"
eval "$(/opt/homebrew/bin/brew shellenv)"
````


Now, open a new shell session and continue.


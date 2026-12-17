# Adding settings to your mod with ConfigurationManager

[Русская версия](AUTHORING.ru.md)

ConfigurationManager gives Abiotic Factor mods an in-game settings panel. You describe your settings in a String
Table, read them with a small function library you copy into your mod, and optionally let the manager apply them
to the world for you.

ConfigurationManager is an **optional** dependency: your mod does not reference any manager asset. Without the
manager (or while no settings terminal is placed in the world) the reader returns the `Default` values from your table,
and hooks are not called. So a mod keeps working without the manager only if it has its own actors (things the player
places or uses) that read the values; a mod whose code runs only in hooks does nothing.

A complete working example is the `CMExampleModAbr9y` mod in this repository (`Examples/CMExampleModAbr9y`). It has
one real setting, `Speed`, which changes the speed of the facility trams, and three demo settings (`TBool`, `TInt`,
`TChoice`) that only show the other types, plus a player setting `Notify` (a player hook writes to chat when it is on);
its table (`Examples/ST_ModSettings_CMExample.csv`) uses format 3 with a briefing and two categories, and `Speed` has
no slider (`Speed.Slider,false`). On mod.io the example lists the manager
as a dependency, so the manager is installed together with it; for your mod this is up to you.

![ModSettings folder of the example mod](images/01-modsettings-folder.png)

## How it works

- A player crafts the **Configuration Manager terminal** from one wood plank (Construction category), places it in
  the world and opens the panel by interacting with it (who may open it: see
  [Who can change settings](#who-can-change-settings)).
- The manager finds every enabled mod that has `ModSettings/ST_ModSettings` and shows its settings.
- Values are stored in the terminal, per world. They survive saving, reloading and packing the terminal into an
  item. A new world starts with defaults.
- The server sends the values to every connected player, so they are the same for everyone in the world.
- Your mod reads values with `CM_Reader` functions, or lets the manager run your hook components from
  `ModSettings/Hooks`.

## Step 1. Describe your settings

**The CSV can be made on the [settings generator page](https://qertyy777.github.io/AbioticFactorModManagerExample/)**

Create a String Table `ModSettings/ST_ModSettings` in your mod (Content Browser → Miscellaneous → String Table) and
fill it with **Import from CSV** (header `Key,SourceString`). Example:

```csv
Key,SourceString
Mod.FormatVersion,1
Mod.DisplayName,My Mod
Speed.Type,Float
Speed.Default,1.0
Speed.Min,0.5
Speed.Max,3.0
Speed.Step,0.1
Speed.Label,Tram speed
Speed.Description,"Speed multiplier for trams in this world."
Speed.Order,10
```

![ST_ModSettings opened in the editor](images/02-string-table.png)

| Key | Value | Required |
|---|---|---|
| `Mod.FormatVersion` | `1`; `2` for categories and a briefing; `3` for player settings and Slider (see below) | yes |
| `Mod.DisplayName` | mod name shown in the panel | no (defaults to the plugin name) |
| `<Key>.Type` | `Bool` / `Int` / `Float` / `Choice` | yes |
| `<Key>.Default` | Bool: `true`/`false` (or `1`/`0`); Int/Float: a number; Choice: option index from `0` | yes |
| `<Key>.Label` | label in the panel | yes |
| `<Key>.Description` | hint under the label | no |
| `<Key>.Min` / `<Key>.Max` | limits for Int/Float, `Min <= Max` | for Int/Float |
| `<Key>.Step` | slider step for Int/Float | no |
| `<Key>.Choices` | options separated by `;`, e.g. `Low;Medium;High` | for Choice |
| `<Key>.Order` | position in the panel (ascending) | no |
| `<Key>.ApplyOn` | `Live` (default) or `WorldReload` | no |
| `Mod.Description` | mod briefing, shown by the **?** button (formats 2 and 3) | no |
| `<Key>.Category` | category header the setting is listed under (formats 2 and 3) | no |
| `Mod.Summary` | one short line under the mod name (formats 2 and 3) | no |
| `Category.<category>.Description` | short line under a category header (formats 2 and 3) | no |
| `<Key>.Scope` | `Server` (default) or `Player` (format 3 only) | no |
| `<Key>.Slider` | `true` (default) or `false`, Int/Float only (format 3 only) | no |

You don't have to write the CSV by hand: the [ModSettings generator](https://qertyy777.github.io/AbioticFactorModManagerExample/)
opens, checks and writes it, and picks the format version for you.

Rules:
- `<Key>` uses Latin letters, digits and `_` only.
- A broken setting (unknown type, missing `Label`, `Min > Max`, a `Choice` without options and so on) is skipped
  silently; the other settings work.
- If `Mod.FormatVersion` is not `1`, `2` or `3`, the whole table is skipped, and a mod without valid settings gets no
  button in the panel.
- Values entered in the panel are clamped to `Min`/`Max` and snapped to `Step`.
- `ApplyOn = WorldReload` currently only adds the note "takes effect after the world is reloaded" in the panel. The
  manager does not delay the value: readers and the hook see the new value right after Apply.

### Format 2: categories, summary and briefing

Set `Mod.FormatVersion` to `2` to use these optional fields. Everything from format 1 stays the same.

```csv
Mod.FormatVersion,2
Mod.Summary,Faster facility trams.
Mod.Description,"Trams move faster.
The speed applies right after Apply."
Category.Trams.Description,How the facility trams move.
Speed.Category,Trams
```

- **Summary.** `Mod.Summary` is one short line shown under your mod's name in the panel.
- **Briefing.** With `Mod.Description` the panel shows a **?** button next to your mod's name; it opens a window with
  the text. `
` starts a new line. Without a description (or with only spaces) there is no button.
- **Categories.** Settings with the same `Category` are listed under one header. Settings without a category come
  first, without a header. Categories are ordered by the smallest `Order` of their settings; inside a category the
  settings follow `Order`. If no setting has a category, the list looks exactly as in format 1.
- **Collapsing.** A category header is a button: all categories are collapsed when the panel opens, and a click
  expands or collapses one. The panel remembers this while it stays open.
- **Category description.** `Category.<category>.Description` is a short line under the header (shown even when the
  category is collapsed). `<category>` is written exactly as in `<Key>.Category`, spaces included.
- Empty (or spaces-only) summaries and descriptions are not shown. `Mod` and `Category` can't be setting keys.
- In a format 1 table these fields are ignored.
- A manager released before format 2 skips a format 2 table entirely, so your mod shows no settings there. Players
  get the new manager from mod.io automatically; a dedicated server that installs mods by hand (`-SideloadMods`)
  needs the manager updated too. If you don't need these fields, stay on format 1.

### Format 3: player settings and Slider

Set `Mod.FormatVersion` to `3` to use `Scope` and `Slider`. Format 3 is format 2 plus these two fields: everything
from formats 1 and 2 (including the briefing and categories) works the same. In a format 1 or 2 table `Scope` and
`Slider` are ignored.

```csv
Mod.FormatVersion,3
Notify.Type,Bool
Notify.Default,true
Notify.Label,Show notifications
Notify.Scope,Player
Speed.Type,Float
Speed.Default,1.0
Speed.Min,0.5
Speed.Max,3.0
Speed.Label,Tram speed
Speed.Slider,false
```

**Scope.** `<Key>.Scope` is `Server` or `Player` (case does not matter).
- `Server` is the default: the field is missing, or has any other value, or the table is format 1 or 2. This is the
  usual setting of the world: one value for everyone, changed by the host, an admin, or everyone when **Allow clients
  to change settings** is on.
- `Player` is a setting of one player: every player has their own value and changes it themselves, with no rights
  needed (see [Who can change settings](#who-can-change-settings)). In the panel such a setting stands in the mod's
  list at its place and has a small head icon with the hint *Your setting: applies only to you*. One **Apply**
  applies both kinds.
- `Scope` is set per setting, not for a whole mod or category.

**Slider.** `<Key>.Slider` is `true` (default) or `false` (case does not matter) and works for `Int` and `Float`. With
`false` the panel shows only the number field, without the slider. `Min` and `Max` stay required and still clamp the
value; `Step` still snaps the typed number. RESET and the view-only mode work as before. For other types the field is
ignored.

**Reading values.**
- A `Server` setting is read with `CM_Reader`, as before: it does not change.
- A `Player` setting is read with `CM_PlayerReader`: copy the `CM_PlayerReader` asset from the example
  (`Content/ModSettings/CM_PlayerReader`) into your mod and compile it. Like `CM_Reader` it uses only engine nodes and
  does not depend on the manager.

  | Function | Returns |
  |---|---|
  | `CM_GetPlayerFloat(Mod, Key, Player)` | Float |
  | `CM_GetPlayerInt(Mod, Key, Player)` | Int |
  | `CM_GetPlayerBool(Mod, Key, Player)` | Bool |
  | `CM_GetPlayerChoice(Mod, Key, Player)` | option index (Int) |
  | `CM_GetPlayerRevision(Player)` | revision of the player's values; `-1` means no values |

  `Player` is an Actor: a player controller or a pawn (the controller is taken from it). **Leave it empty to read the
  local player's value.** On a client only the local player's values exist; on the server you can pass any player.
- The wrong reader returns `<Key>.Default` from your table: `CM_Reader` for a `Player` key, and `CM_PlayerReader` for
  a `Server` key. The same happens without the manager or while no terminal is in the world.

**Player hooks.** Put `ActorComponent` Blueprints in `/<mod id>/ModSettings/PlayerHooks/` (no subfolders; the setup and
the rules are as for hooks in Step 4). The manager creates them for every player, on the server and on that player's
own machine, when the player's settings appear (the player joins, or the terminal appears) and after every Apply of
that player's values (old hooks are removed, new ones are created). A hook finds its player with `Get Owner` (it is
the player's controller) and reads values with `CM_PlayerReader(Mod, Key, Get Owner)`. Here, unlike server hooks,
using `Get Owner` is intended, but cast it only to engine classes (such as `PlayerController`), never to a manager
class.

**Storage.** Player values are stored in the world together with the terminal's values, and every player has their
own in each world. They survive the player leaving and rejoining, saving and reloading the world, a server restart
and packing the terminal into an item. A new player gets `<Key>.Default`. Only values that differ from `Default` are
stored.
- Moving a key from `Server` to `Player` (or back) does **not** migrate anything: the old values are ignored and
  everyone starts from `Default`. Warn your players if you do this.
- If a mod is disabled, its players' values are lost the next time the manager saves; when you enable it again,
  everyone starts from `Default`.
- The manager keeps the values of at most 32 players per world; when there are more, the player who changed their
  settings longest ago is dropped (to `Default`).
- With no terminal in the world there are no player values (like server values): everything reads `Default`.

**Old managers.** A manager released before format 3 skips a format 3 table entirely, with the reason `unsupported
FormatVersion`, so your mod shows no settings there. Players get the new manager from mod.io automatically; a dedicated
server that installs mods by hand (`-SideloadMods`) needs the manager updated too. If you need neither `Scope` nor
`Slider`, stay on format 1 or 2.

## Step 2. Copy the reader

Copy the `CM_Reader` asset from the example (`Content/ModSettings/CM_Reader`) into your mod and compile it. It is a
Blueprint Function Library that uses only engine nodes, so it does not create a dependency on the manager.

## Step 3. Read values

Call the `CM_Reader` functions where you need a value. Arguments: your mod id and the `<Key>` from the table. While
the manager has published no value (no manager, no terminal in the world), a function returns `<Key>.Default` from
your `/<mod id>/ModSettings/ST_ModSettings`; if the key is not in the table, it returns `0` / `false`.

| Function | Returns |
|---|---|
| `CM_GetFloat(Mod, Key)` | Float |
| `CM_GetInt(Mod, Key)` | Int |
| `CM_GetBool(Mod, Key)` | Bool |
| `CM_GetChoice(Mod, Key)` | option index (Int) |
| `CM_GetRevision()` | settings revision number; `-1` means no manager or no terminal |

**Mod id** is the name of your plugin folder as the Mod Kit created it, including the generated suffix — for the
example it is `CMExampleModAbr9y`, not `CMExampleMod`. It is also the root of your content paths
(`/CMExampleModAbr9y/...`).

Example: `CM_GetFloat("MyModAbc12", "Speed")`.

![CM_GetFloat call](images/03-reader-call.png)

The reader works on the server, in single player and on multiplayer clients: every player gets the values the
server applied.

**Changes during play.** Settings can be changed at any time. If the value must be applied to the world
(changing properties of game actors and so on), use a hook (step 4) — the manager calls it when the world loads and
after every change. If the value is used by your own object, read it at the moment of use (not every frame: the
reader searches for an actor) or compare `CM_GetRevision()` with a remembered value about once per second and re-read
on change. Do not read it only once in your object's `BeginPlay`: the terminal may load later than your object.

## Step 4. Hook: applying settings to the world (optional)

A mod has no place where its code runs on its own: code only runs in things the player places or uses. So the
manager runs your code for you through a hook — a component it creates itself.

1. Create a folder `Hooks` inside your `ModSettings` folder and create **Blueprint Class → ActorComponent** there:
   `/<mod id>/ModSettings/Hooks/<any name>`. You can have as many hooks as you like, with any names; every
   `ActorComponent` Blueprint directly in `Hooks` is a hook (subfolders are not searched, other assets are skipped).
   Hooks are only looked for in mods whose `ModSettings/ST_ModSettings` has at least one valid setting.
2. In Class Defaults turn off **Start with Tick Enabled** and **Component Replicates**.
3. In **Event Begin Play** read your values with `CM_Reader` and apply them. Write absolute values
   (`base × multiplier`), never multiply the current value: `BeginPlay` runs many times.

The example has one hook, `Hooks/CM_HookTrams`. It finds all trams and sets their speed (`SetTramSpeed` is a function
inside the hook that loops over `GetAllActorsOfClass(Tram_ParentBP)` and sets `TramSpeed = 500 × Mult`,
`TramSpeedUnattended = 1500 × Mult`).

`BeginPlay` of every hook runs:
- when a world with a settings terminal is loaded;
- after every **Apply** in the panel (the old hooks are removed and new ones are created);
- when a terminal is placed, and when the terminal that carries the hooks is removed while another terminal remains;
- on a multiplayer client: when the client receives the terminal (on joining or when it comes into the world) and
  every time new values arrive from the server.

Rules:
- Hooks run **on the server and on every client** (and in single player), each machine creates its own hook
  components. If your hook changes something the game replicates from the server (actor properties set on the
  server, items, world state), do that part only on the server: **Switch Has Authority → Authority**. Things each
  machine computes locally can be set everywhere. The order in which hooks run is not defined.
- The hook is attached to the terminal, but **do not access its owner** (`Get Owner → Cast To …Terminal`): that would
  make your mod depend on the manager.
- **Event End Play** is optional. Without it, after the last terminal is removed the applied values stay until the
  world is reloaded. If you want the effect to disappear immediately, restore the game defaults in `End Play`.
  `End Play` also runs when the hook is recreated after Apply, right before the new `BeginPlay`.
- Without the manager, or without a terminal in the world, the hook is never called and the game keeps its own
  defaults.

## Who can change settings

- **Single player and the host of a listen server** — always.
- **Server admins (moderators)** — always. On a dedicated server a player is a moderator when their SteamID64 is
  listed in `AbioticFactor\Saved\SaveGames\Server\Admin.ini` (`[Moderators]`, `Moderator=<SteamID64>`) or after the
  game's admin login.
- **Other players** — only when **Allow clients to change settings** is on. This is the manager's own setting: it is
  in the panel under **Configuration Manager**, off by default, and only the host or an admin can change it.
- **Player settings** (`Scope = Player`, format 3) — every player changes their own, without any rights and even when
  **Allow clients to change settings** is off. The rules above are only about server settings. **Apply** is enabled
  for a player without rights if they have at least one player setting in any mod, and it changes only their own
  values; server settings stay locked.
- A player without rights still opens the panel, read-only: they see the current values, but the value controls,
  RESET buttons and **Apply** are disabled, and the panel says *View only: only the host or an admin can change
  settings.* (for a mod with player settings: *You can change only your settings.*) The server rejects their changes to
  server settings anyway.
- **Allow clients to change settings** itself is locked in the panel for everyone except the host and admins.

## Checking your mod

The manager does not write messages to the chat or the log. To check your table, place the terminal and open the
panel:
- your mod has a button with the number of valid settings next to it;
- every setting you described is in the list; a missing setting was skipped because of an error in its keys;
- no button means the table was not found or has no valid settings (`Mod.FormatVersion`, path
  `ModSettings/ST_ModSettings`);
- format 2: headers appear for your categories, and the **?** button opens your description.

To check the reader or a hook, write the value to the chat while testing (`Get Game Mode → Cast To
Abiotic_Survival_GameMode → Send Text Chat Message To All Players`, works on the server; `Print String` is not shown
in the release game). The chat messages also go to the game log
`%LOCALAPPDATA%\AbioticFactor\Saved\Logs\AbioticFactor.log` (lines with `CHAT LOG:`).

## Current limitations

- `ApplyOn = WorldReload` is only a note in the panel (see Step 1).
- Without the manager installed, or without a terminal in the world, a mod works only through its own actors (with
  default values). A mod without its own actors, whose code runs only in hooks, does not work.

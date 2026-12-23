# Jumper for Zed

The [Jumper](https://github.com/jumper-lang/jumper) language in Zed. Scripts (`.jmp`), configs (`.jmc`)
and access policies (`.jma`) share one Tree-sitter grammar and have separate file icons.

Tree-sitter provides syntax highlighting, bracket matching and indentation even without Java.
The Rust adapter starts Jumper's own language server (`jmp --lsp`, Java 21+) for diagnostics,
completion, hover and go-to-definition.

## Build

Install Git, Node.js 20+, Tree-sitter CLI 0.26 and Rust through rustup. From this directory run

```sh
rustup target add wasm32-wasip2
node scripts/prepare.mjs
node scripts/test.mjs
```

In Zed, open **Extensions**, click **Install Dev Extension** and select the `jumper-zed` directory
containing the generated `extension.toml`. Keep Zed open while it downloads the WASI SDK and builds
the grammar. Select **Jumper Dark** or **Jumper Light** as the icon theme and open [tests/sample.jmp](tests/sample.jmp).

Zed checks out grammars by Git revision. The preparation script generates the parser in a local
Git repository under `.local/tree-sitter-jumper` and writes its URL and revision to `extension.toml`.
Run it again after moving the checkout or changing the grammar, then rebuild the dev extension.
Publishing requires a manifest that points to a publicly accessible grammar revision.

## Settings

On first use the adapter downloads [jmp.jar 0.11.0](https://github.com/jumper-lang/jumper/releases/tag/v0.11.0)
and checks its SHA-256 against the value pinned in [src/lib.rs](src/lib.rs). By default it runs
`java` from `PATH`. To use a local build of Jumper, set the absolute path to the JAR in Zed's settings.

```json
{
  "lsp": {
    "jumper": {
      "settings": {
        "jar": "/path/to/jumper/lang/build/libs/jmp.jar"
      }
    }
  }
}
```

- `lsp.jumper.binary.path` selects the Java executable.
- `lsp.jumper.binary.arguments` passes extra JVM arguments, such as `["-Xmx512m"]`.
- `lsp.jumper.settings.jar` selects a local JAR and skips the download.

The adapter appends `-cp <jar> me.padej.jumper.Main --lsp` to the JVM arguments.

## Icons

If [JetBrains Icons](https://github.com/ziishaned/zed-jetbrains-icons) is installed when you run
`node scripts/prepare.mjs`, the script copies its themes and adds the light and dark Jumper icons
adapted from [jumper-intellij](https://github.com/jumper-lang/jumper-intellij). Otherwise it uses
the icons from [jumper-vscode](https://github.com/jumper-lang/jumper-vscode).

Use `node scripts/prepare.mjs --vscode` to force the VS Code icons. For a custom Zed installation,
set `ZED_EXTENSIONS_DIR` to the `extensions/installed` directory. After installing or updating
JetBrains Icons, rerun the script and rebuild the extension. The script leaves the original theme
and your settings intact. Git ignores the local copy of the theme.

## Layout

- [grammar/grammar.js](grammar/grammar.js) defines the tokens and bracket groups used for highlighting.
- [languages/jumper/](languages/jumper/) contains the language configuration and Tree-sitter queries.
- [extension.template.toml](extension.template.toml) is the source for the local manifest.
- [scripts/test.mjs](scripts/test.mjs) checks the grammar, highlight captures and icon paths.
  Pass additional Jumper files to test them alongside the sample.

```sh
cargo build --locked --release --target wasm32-wasip2
node scripts/test.mjs ../jumper/jmp-test/main.jmp ../jumper/jmp-test/config.jmc
```

See Zed's documentation on [language extensions](https://zed.dev/docs/extensions/languages)
and [icon themes](https://zed.dev/docs/extensions/icon-themes).

## Interrupted builds on Windows

Check `%LOCALAPPDATA%\Zed\logs\Zed.log` for `extension_builder` entries. A complete build has both
`extension.wasm` and `grammars/jumper.wasm`. If Zed built the Rust adapter but the SDK download
stopped, you can build the grammar with Zig 0.16. Run these commands in PowerShell from the
prepared checkout. The last command registers the extension only if it is missing.

```powershell
New-Item -ItemType Directory -Force grammars | Out-Null
zig cc -target wasm32-wasi -Os -fPIC -shared -mexec-model=reactor '-Wl,--export=tree_sitter_jumper' -I.local/tree-sitter-jumper/src .local/tree-sitter-jumper/src/parser.c -o grammars/jumper.wasm
if ($LASTEXITCODE -ne 0 -or !(Test-Path ./extension.wasm)) { throw "Incomplete build" }
$dest = Join-Path $env:LOCALAPPDATA 'Zed/extensions/installed/jumper'
if (!(Test-Path $dest)) { New-Item -ItemType Junction -Path $dest -Target $PWD.Path }
```

Open `tests/sample.jmp` and look for `me.padej.jumper.Main` and `--lsp` in the Zed log.
